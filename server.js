import { randomUUID } from "node:crypto";
import http from "node:http";
import cors from "cors";
import express from "express";
import pino from "pino";
import pinoPretty from "pino-pretty";
import WebSocket, { WebSocketServer } from "ws";

const app = express();
const logger = pino(pinoPretty());

app.use(cors());
app.use(express.json());


app.use((req, res, next) => {
  res.setHeader("Content-Type", "application/json");
  next();
});

const userState = [];
app.post("/new-user", async (request, response) => {
  console.log('📦 request.body:', request.body);
  const { name } = request.body;
  if (!name || name.trim() === "") {
    const result = {
      status: "error",
      message: "Name is required!", 
    };
    return response.status(409).send(JSON.stringify(result));
  }
  
  const isExist = userState.find((user) => user.name === name);
  if (!isExist) {
    const newUser = {
      id: randomUUID(),
      name: name,
    };

    userState.push(newUser);
    const result = {
      status: "ok",
      user: newUser,
    };
    
    logger.info(`New user created: ${JSON.stringify(newUser)}`);
    
    return response.status(201).send(JSON.stringify(result));   

       




  } else {
    const result = {
      status: "error",
      message: "This name is already taken!",
    };
    logger.error(`User with name "${name}" already exist`);
    return response.status(400).send(JSON.stringify(result));
  }
});

const server = http.createServer(app);
const wsServer = new WebSocketServer({ server });
wsServer.on("connection", (ws) => {
  ws.on("message", (msg) => {
    const receivedMSG = JSON.parse(msg);
    logger.info(`Message received: ${JSON.stringify(receivedMSG)}`);
    // обработка выхода пользователя
    if (receivedMSG.type === "exit") {
      const idx = userState.findIndex(
        (user) => user.name === receivedMSG.user.name
      );
      if (idx !== -1) {
        userState.splice(idx, 1);
        logger.info(`User with name "${receivedMSG.user.name}" has been deleted`);
      }

      [...wsServer.clients]
        .filter((o) => o.readyState === WebSocket.OPEN)
        .forEach((o) => o.send(JSON.stringify(userState)));
      logger.info(`User with name "${receivedMSG.user.name}" has been deleted`);
      return;
    }
    // обработка отправки сообщения
    if (receivedMSG.type === "send") {
        const messageWithServerData = {
        type: "send",
        created: new Date().toISOString(),
        user: receivedMSG.user, 
        text: receivedMSG.text
      }

       const outgoingJSON = JSON.stringify(messageWithServerData);     

      
      [...wsServer.clients]
        .filter((o) => o.readyState === WebSocket.OPEN)
        .forEach((o) => o.send(outgoingJSON));
      logger.info("Message sent to all users");
    }
  });
  [...wsServer.clients]
    .filter((o) => o.readyState === WebSocket.OPEN)
    .forEach((o) => o.send(JSON.stringify(userState)));
});

const port = process.env.PORT || 3000;

const bootstrap = async () => {
  try {
    server.listen(port, () =>
      logger.info(`Server has been started on http://localhost:${port}`)
    );
  } catch (error) {
    logger.error(`Error: ${error.message}`);
  }
};

bootstrap();
