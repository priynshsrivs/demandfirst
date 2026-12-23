// Used only by the build: renders the landing page to HTML, so it can be read
// before the app starts, and without JavaScript at all.
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { createPath, Router, type To } from "react-router-dom";
import { Screens } from "./App";

const nowhere = () => {};
const navigator = {
  createHref: (to: To) => `#${typeof to === "string" ? to : createPath(to)}`,
  push: nowhere,
  replace: nowhere,
  go: nowhere,
};

export const render = () =>
  renderToString(
    <StrictMode>
      <Router location="/" navigator={navigator} static>
        <Screens />
      </Router>
    </StrictMode>,
  );
