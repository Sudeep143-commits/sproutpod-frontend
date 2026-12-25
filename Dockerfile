
FROM nginx:1.27.5-alpine

RUN apk add --no-cache curl ca-certificates

ENV API_GATEWAY_URL=http://api-gateway:8080

COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY dist/ /usr/share/nginx/html/

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
