# syntax=docker/dockerfile:1
# AETERNIS – gemeinsames PHP-Image für php-fpm, game-worker, migration und backup.

FROM composer:2.8 AS composer

FROM php:8.3.14-fpm-alpine3.20 AS base
RUN apk add --no-cache sqlite tzdata \
 && docker-php-ext-install -j"$(nproc)" pcntl opcache \
 && php -m | grep -qi pdo_sqlite
COPY docker/php/php.ini /usr/local/etc/php/conf.d/zz-aeternis.ini
COPY docker/php/fpm.conf /usr/local/etc/php-fpm.d/zz-aeternis.conf
WORKDIR /var/www/aeternis

FROM base AS vendor
COPY --from=composer /usr/bin/composer /usr/bin/composer
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-interaction --no-progress --prefer-dist --no-scripts --no-autoloader

FROM base AS app
COPY --from=composer /usr/bin/composer /usr/bin/composer
COPY --from=vendor /var/www/aeternis/vendor ./vendor
COPY composer.json composer.lock ./
COPY bin ./bin
COPY config ./config
COPY database ./database
COPY src ./src
COPY public ./public
RUN composer dump-autoload --no-dev --optimize --classmap-authoritative \
 && rm /usr/bin/composer \
 && mkdir -p storage/database storage/assets storage/backups storage/exports storage/logs \
 && chown -R www-data:www-data storage \
 && chmod -R o-rwx storage
USER www-data
ENV AETERNIS_DB_PATH=/var/www/aeternis/storage/database/aeternis.sqlite \
    AETERNIS_BACKUP_DIR=/var/www/aeternis/storage/backups \
    AETERNIS_EXPORT_DIR=/var/www/aeternis/storage/exports
EXPOSE 9000
CMD ["php-fpm", "-F"]

# Entwicklungs-/Test-Image mit Dev-Abhängigkeiten (PHPUnit, PHPStan)
FROM base AS test
COPY --from=composer /usr/bin/composer /usr/bin/composer
COPY . .
RUN composer install --no-interaction --no-progress --prefer-dist
CMD ["vendor/bin/phpunit"]

# Webserver-Image: nginx mit den statischen Dateien aus public/
FROM nginx:1.27.3-alpine AS web
COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY docker/nginx/locations.inc /etc/nginx/snippets/aeternis-locations.inc
COPY public /var/www/aeternis/public
