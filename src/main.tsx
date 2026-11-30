import { createRoot } from "react-dom/client";
import ArcadeHub from "./components/ArcadeHub";
import "./styles/racing.css";
import "./styles/arcade-hub.css";
import "./styles/ball-guys.css";

createRoot(document.getElementById("root")!).render(<ArcadeHub />);
