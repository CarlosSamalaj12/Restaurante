function i(n){var t;const e=String(n||"").trim();if(!e)return null;if(/^(data:|blob:|https?:\/\/)/i.test(e))return e;try{if(typeof window<"u"&&((t=window.location)!=null&&t.origin))return new URL(e,window.location.origin).href}catch{}return e}function o(n){const e=i(n);return e?`
    <div class="logo-box">
      <img src="${e.replace(/"/g,"&quot;")}" alt="" onerror="if(this.parentElement){this.parentElement.style.display='none';}else{this.style.display='none';}" />
    </div>
  `:""}function a(n="__thermalPrinted"){return`
    <script>
      (function() {
        var flag = ${JSON.stringify(n)};
        function runPrint() {
          if (window[flag]) return;
          window[flag] = true;
          try {
            var imgs = document.querySelectorAll('img');
            for (var i = 0; i < imgs.length; i++) {
              if (!imgs[i].complete || imgs[i].naturalWidth === 0) {
                var box = imgs[i].parentElement;
                if (box && box.classList && box.classList.contains('logo-box')) {
                  box.style.display = 'none';
                } else {
                  imgs[i].style.display = 'none';
                }
              }
            }
          } catch (e) {}
          try { window.focus(); } catch (e) {}
          try { window.print(); } catch (e) {}
          if (window.self === window.top) {
            setTimeout(function() {
              try { window.close(); } catch (e) {}
            }, 500);
          }
        }

        function waitImagesAndPrint() {
          var imgs = Array.prototype.slice.call(document.querySelectorAll('img'));
          var pending = imgs.filter(function(img) { return !img.complete; });
          if (pending.length === 0) {
            setTimeout(runPrint, 60);
            return;
          }
          var remaining = pending.length;
          var done = function() {
            remaining--;
            if (remaining <= 0) setTimeout(runPrint, 60);
          };
          pending.forEach(function(img) {
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          });
          setTimeout(runPrint, 1500);
        }

        if (document.readyState === 'complete') {
          waitImagesAndPrint();
        } else {
          window.addEventListener('load', waitImagesAndPrint, { once: true });
          setTimeout(runPrint, 1800);
        }
      })();
    <\/script>
  `}function s(n){return String(n||"").replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu,"").replace(/\s{2,}/g," ").trim()}export{a,o as b,s};
