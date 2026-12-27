// Configuracion de PM2 para los 4 sitios del POS.
// Todas las apps usan la zona horaria de Guatemala.
//
// Uso:
//   pm2 start ecosystem.config.cjs          # inicia las 4 apps
//   pm2 restart ecosystem.config.cjs        # reinicia las 4 apps
//   pm2 start ecosystem.config.cjs --only rest-rony
//
// Cada app corre desde su propia carpeta y lee su propio .env.
// El .env manda sobre la base de datos. Aqui manda el puerto y la zona horaria.

module.exports = {
  apps: [
    {
      name: "restaurante-pos",
      script: "server.js",
      cwd: "/var/www/Restaurante",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
        TZ: "America/Guatemala",
      },
      out_file: "/var/log/pm2/restaurante-pos-out.log",
      error_file: "/var/log/pm2/restaurante-pos-error.log",
      merge_logs: true,
      time: true,
    },
    {
      name: "rest-rest",
      script: "server.js",
      cwd: "/var/www/restcafe",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
        PORT: 3001,
        TZ: "America/Guatemala",
      },
      out_file: "/var/log/pm2/rest-rest-out.log",
      error_file: "/var/log/pm2/rest-rest-error.log",
      merge_logs: true,
      time: true,
    },
    {
      name: "rest-baruch",
      script: "server.js",
      cwd: "/var/www/RestauranteBaruch",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
        PORT: 3002,
        TZ: "America/Guatemala",
      },
      out_file: "/var/log/pm2/rest-baruch-out.log",
      error_file: "/var/log/pm2/rest-baruch-error.log",
      merge_logs: true,
      time: true,
    },
    {
      name: "rest-rony",
      script: "server.js",
      cwd: "/var/www/RestRony",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
        PORT: 3003,
        TZ: "America/Guatemala",
      },
      out_file: "/var/log/pm2/rest-rony-out.log",
      error_file: "/var/log/pm2/rest-rony-error.log",
      merge_logs: true,
      time: true,
    },
  ],
};
