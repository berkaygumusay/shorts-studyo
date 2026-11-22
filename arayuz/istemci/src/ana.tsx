import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Uygulama } from "./uygulama";
import "./stil.css";

const kok = document.getElementById("kok");
if (kok === null) throw new Error("kök öğe yok");
createRoot(kok).render(
  <StrictMode>
    <Uygulama />
  </StrictMode>,
);
