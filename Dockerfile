FROM alpine:3.20
RUN apk add --no-cache curl iproute2 bind-tools netcat-openbsd busybox-extras || true
COPY start.sh /start.sh
RUN chmod +x /start.sh
EXPOSE 3000
CMD ["/bin/sh","/start.sh"]
