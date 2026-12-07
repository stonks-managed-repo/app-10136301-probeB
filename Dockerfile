FROM alpine:3.20
RUN apk add --no-cache curl
COPY start.sh /start.sh
RUN chmod +x /start.sh
EXPOSE 3000
CMD ["/bin/sh","/start.sh"]
