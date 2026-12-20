import test from "node:test";
import assert from "node:assert/strict";
import { check } from "./ai.js";
import { runExample } from "./examples.js";
test("A target is not an achieved result", () => {
  assert.equal(check({text:"Achieved 99% accuracy",files:["app.py"]},{files:["app.py"],readme:"Target: 99% accuracy"}).verified,false);
});
test("SQL declarations include their exact source line", () => {
  const result = runExample({name:"demo/app",sha:"a".repeat(40),files:{"schema.sql":"-- example\nCREATE TABLE sales (id int);"}});
  assert.equal(result.bullets[0].citations[0].start,2);
});
