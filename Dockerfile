FROM node:16.20.0-bullseye-slim

WORKDIR /saas

COPY package*.json ./

RUN npm install

COPY . .
# RUN npm run build

EXPOSE 3000

CMD ["npm", "run", "dev"]