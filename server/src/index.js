import app from "./app.js";
import { env } from "./config/env.js";
import {
  startDeadlineNotifications,
} from "./services/deadlineNotifications.js";

app.listen(env.port, () => {
  console.log(
    `TaskFlow server đang chạy tại http://localhost:${env.port}`
  );

  startDeadlineNotifications();
});