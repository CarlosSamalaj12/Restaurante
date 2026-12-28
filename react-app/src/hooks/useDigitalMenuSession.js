// react-app/src/hooks/useDigitalMenuSession.js
// Hook especializado para persistencia de huella digital, sesión de mesa y monitoreo de cuenta

import { useState, useEffect, useRef, useCallback } from 'react';
import api from '../api';

export function useDigitalMenuSession(slug, tableToken, onSessionInvalidated = null) {
  // Huella persistente del dispositivo móvil del comensal
  const getDeviceFingerprint = useCallback(() => {
    let fp = localStorage.getItem('sama_diner_device_fp');
    if (!fp) {
      fp = 'dev_' + Math.random().toString(36).substring(2) + Date.now().toString(36);
      localStorage.setItem('sama_diner_device_fp', fp);
    }
    return fp;
  }, []);

  const [sessionData, setSessionData] = useState(() => {
    try {
      const saved = localStorage.getItem(`sama_diner_session_${slug}`);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [accountClosedNotice, setAccountClosedNotice] = useState(false);
  const wasActiveRef = useRef(false);
  const onInvalidatedRef = useRef(onSessionInvalidated);

  useEffect(() => {
    onInvalidatedRef.current = onSessionInvalidated;
  }, [onSessionInvalidated]);

  const clearSession = useCallback(() => {
    localStorage.removeItem(`sama_diner_session_${slug}`);
    setSessionData(null);
    wasActiveRef.current = false;
  }, [slug]);

  // Vincular sesión de dispositivo (nueva cuenta o unirse a existente)
  const bindSession = useCallback(async ({ tableId, joinAccountId = null, alias = 'Comensal', menuId = 1 }) => {
    try {
      const fp = getDeviceFingerprint();
      const res = await api.digitalMenu.bindDeviceSession(
        {
          tableId,
          deviceFingerprint: fp,
          guestAlias: alias,
          joinAccountId,
          menuId,
        },
        tableToken
      );
      const enriched = {
        ...res,
        tableId: Number(res.tableId || tableId),
        tableToken: tableToken || '',
      };
      setSessionData(enriched);
      wasActiveRef.current = true;
      localStorage.setItem(`sama_diner_session_${slug}`, JSON.stringify(enriched));
      return enriched;
    } catch (err) {
      console.warn('Error vinculando sesión de comensal:', err.message);
      throw err;
    }
  }, [slug, tableToken, getDeviceFingerprint]);

  // Monitorear inmediatamente al montar y luego cada 20s si la cuenta fue pagada/cerrada en el POS
  useEffect(() => {
    if (!sessionData?.sessionToken) return;
    let cancelled = false;

    const verifyNow = async () => {
      try {
        const status = await api.digitalMenu.checkSessionStatus(sessionData.sessionToken);
        if (cancelled) return;
        const isActive = Boolean(status?.active ?? status?.valid);
        if (isActive) {
          wasActiveRef.current = true;
        } else {
          const hadActive = wasActiveRef.current;
          clearSession();
          if (hadActive) {
            setAccountClosedNotice(true);
          }
          if (typeof onInvalidatedRef.current === 'function') {
            onInvalidatedRef.current({ wasActive: hadActive });
          }
        }
      } catch (e) {
        // Tolerancia a fallos momentáneos de red
      }
    };

    verifyNow();
    const interval = setInterval(verifyNow, 20000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [sessionData?.sessionToken, clearSession]);

  return {
    sessionData,
    setSessionData,
    bindSession,
    clearSession,
    accountClosedNotice,
    setAccountClosedNotice,
    getDeviceFingerprint,
  };
}
