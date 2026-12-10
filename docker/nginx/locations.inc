# Gemeinsame Location-Blöcke für HTTP und HTTPS (wird von default.conf/https.conf eingebunden)
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Referrer-Policy "same-origin" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;

# Versteckte und interne Dateien niemals ausliefern
location ~ /\. { deny all; return 404; }
location ~* \.(?:sqlite|sqlite3|db|db-wal|db-shm|bak|sql|env|ini|log|lock|md|yml|yaml|dist|phar)$ { deny all; return 404; }

location = /healthz {
    access_log off;
    default_type text/plain;
    return 200 "ok\n";
}

location ~ ^/(?:css|js|images|shaders|assets|models)/ {
    try_files $uri =404;
    add_header Cache-Control $asset_cache always;
    add_header X-Content-Type-Options "nosniff" always;
    access_log off;
}

location = /favicon.ico { try_files /images/favicon.svg =404; access_log off; }

location / {
    try_files $uri /index.php$is_args$args;
}

# Nur der Front-Controller darf ausgeführt werden
location = /index.php {
    fastcgi_pass app:9000;
    fastcgi_index index.php;
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME $document_root/index.php;
    fastcgi_param DOCUMENT_ROOT $document_root;
    fastcgi_param HTTP_PROXY "";
    # Diese Kopfzeilen setzt nginx selbst (keine Duplikate)
    fastcgi_hide_header X-Content-Type-Options;
    fastcgi_hide_header X-Frame-Options;
    fastcgi_hide_header Referrer-Policy;
    fastcgi_read_timeout 60s;
    fastcgi_buffers 16 16k;
    fastcgi_buffer_size 32k;
}

location ~ \.php$ { return 404; }
