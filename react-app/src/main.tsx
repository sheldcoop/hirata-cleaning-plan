import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { loadAppConfig } from "./config/app-config";
import { createRepository } from "./repositories/factory";
import { loadCurrentUser } from "./identity/current-user";
import "./styles/hirata.css";

const config = loadAppConfig();
const root = createRoot(document.getElementById("root")!);
void loadCurrentUser({ name: config.devUserName, email: config.devUserEmail }).then((user) => {
  root.render(<StrictMode><App appName={config.appName} repository={createRepository(config)} currentUser={user} /></StrictMode>);
});
