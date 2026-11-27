# docker build -t beckscreen-relay -f relay/deploy/Dockerfile relay
# docker run -d --restart=always -p 47100:47100 -e RELAY_KEY=<secret> --name beckscreen-relay beckscreen-relay
FROM node:22-alpine
COPY beckscreen-relay.js /app/beckscreen-relay.js
USER node
ENV RELAY_PORT=47100 RELAY_HOST=0.0.0.0
EXPOSE 47100
CMD ["node", "/app/beckscreen-relay.js"]
