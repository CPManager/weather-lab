FROM python:3.12-alpine
WORKDIR /app
COPY server.py /app/server.py
RUN adduser -D -H -u 1001 kma
USER 1001
EXPOSE 5000
CMD ["python3", "/app/server.py"]
