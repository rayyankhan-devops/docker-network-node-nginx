# Single-stage Dockerfile for the Nginx frontend and reverse proxy
FROM nginx:alpine

# Copy custom Nginx server configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Set document root and copy static site assets
WORKDIR /usr/share/nginx/html
COPY site/ .

# Expose HTTP port
EXPOSE 80

# Keep Nginx running in the foreground inside the container
CMD ["nginx", "-g", "daemon off;"]
