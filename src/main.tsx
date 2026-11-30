import { createRoot } from "react-dom/client";
import ArcadeHub from "./launcher/ArcadeHub";
import "./launcher/arcade-hub.css";
import "./racing/styles/racing.css";
import "./ball-guys/styles/ball-guys.css";

createRoot(document.getElementById("root")!).render(<ArcadeHub />);
