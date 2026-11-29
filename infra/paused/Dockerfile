# Shown in place of a team's app when hosts take it offline (FR-008a/b). Serves on $PORT (8080)
# and answers 200 at /, so the Express health check stays green and the URL stays friendly.
FROM busybox:1.37
WORKDIR /www
COPY public/ ./
ENV PORT=8080
EXPOSE 8080
CMD ["sh", "-c", "httpd -f -p ${PORT} -h /www"]
