# Single-stage Dockerfile for the Node.js Express backend
FROM node:20-alpine

# Set working directory inside the container
WORKDIR /app

COPY package*.json ./ 
RUN npm install

# Copy application source
COPY server.js ./

# Internal container port (not published to host in the networking demo)
EXPOSE 3000

CMD ["node", "server.js"]
