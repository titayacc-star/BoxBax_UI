
  import { createRoot } from "react-dom/client";
  import App from "./app/App";
  import "./styles/index.css";

  console.log("BoxBax UI loaded ✅");

  createRoot(document.getElementById("root")!).render(<App />);
  