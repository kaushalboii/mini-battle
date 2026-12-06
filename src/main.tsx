import { createRoot } from "react-dom/client";
import ArcadeHub from "./launcher/components/ArcadeHub";
import "./launcher/styles/arcade-hub.css";
import "./racing/styles/racing.css";
import "./ball-guys/styles/ball-guys.css";
import "./school-days/styles/school-days.css";
import "./last-light/styles/last-light.css";

createRoot(document.getElementById("root")!).render(<ArcadeHub />);
