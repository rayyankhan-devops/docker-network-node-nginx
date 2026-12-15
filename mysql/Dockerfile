FROM mysql:8.0

ENV MYSQL_ROOT_PASSWORD=root \
    MYSQL_DATABASE=demo_db \
    MYSQL_USER=demo \
    MYSQL_PASSWORD=demo123

COPY init.sql /docker-entrypoint-initdb.d/init.sql

EXPOSE 3306