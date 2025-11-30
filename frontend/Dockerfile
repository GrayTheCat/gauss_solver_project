# Використовуємо Node.js для розробки
FROM node:18-alpine

WORKDIR /app

# Копіюємо файли пакетів
COPY package*.json ./

# Встановлюємо залежності
RUN npm install

# Копіюємо весь код
COPY . .

# Відкриваємо порт 3000
EXPOSE 3000

# Запускаємо сервер розробки
CMD ["npm", "start"]