import { render } from "preact";
import { App } from "./App";
import { startUrlState } from "./urlState";
import "./styles.css";

render(<App />, document.getElementById("app")!);
startUrlState();
