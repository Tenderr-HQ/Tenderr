import assert from "node:assert/strict";
import test from "node:test";
import { safeMessage, toApiError } from "../lib/api/errors";
import { toast } from "../lib/toast";
import { toast as sonner, type ToastT } from "sonner";

function failure(status: number, data: unknown) {
  return toApiError({ isAxiosError: true, response: { status, data } });
}

test("keeps validation and recovery fields without displaying raw payloads", () => {
  for (const status of [400, 409, 422]) {
    const error = failure(status, { username: ["That username is taken."] });
    assert.equal(error.message, "That username is taken.");
    assert.deepEqual(error.fields.username, [error.message]);
    assert.equal(toApiError(error),error);
  }
  assert.equal(failure(400,{detail:"Invalid or expired token."}).code,"invalid_token");
  assert(failure(400,{token:["invalid"]}).fields.token);
});

test("handles HTTP, timeout and transport errors safely", () => {
  for (const status of [400, 401, 403, 404, 409, 422, 429, 500]) {
    for (const data of ["<html>private</html>",{detail:"Traceback private"},{secret:["private"]},null,{}]) {
      const message = failure(status,data).message;
      assert(message && !message.includes("private"));
    }
  }
  assert.match(toApiError({isAxiosError:true,code:"ETIMEDOUT"}).message,/timed out/);
  assert.match(toApiError({isAxiosError:true}).message,/connection/);
  for(const text of ["Bearer fixture","Cookie: fixture","api_key=fixture","password: fixture","at fn (file.js:4)","<div>fixture</div>"]) {
    assert.equal(safeMessage(text,"fallback"),"fallback");
  }
});

test("same feedback coalesces and promises update a single card", async () => {
  assert.equal(toast.info("Hello"),toast.info("Hello"));
  const labels={loading:"Working",success:"Done",error:"Try again"};
  const operation=toast.promise(Promise.resolve(42),labels,"task");
  const current=()=>sonner.getHistory().filter((item): item is ToastT => item.id === "task" && "type" in item);
  assert.equal(current()[0].type,"loading");
  assert.equal(await operation,42);
  assert.equal(current()[0].type,"success");
  await assert.rejects(toast.promise(Promise.reject(new Error("private")),labels,"task"));
  assert.equal(current().length,1);
  assert.equal(current()[0].type,"error");
  assert.equal(current()[0].title,"Try again");
});
