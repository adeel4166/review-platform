"use client";

import { useEffect, useRef, useState } from "react";
import { initializePaddle, type Paddle } from "@paddle/paddle-js";
import { useT } from "@/i18n/client";

/** Reads `_ptxn` from the URL and opens Paddle's checkout for it (Paddle.js also does this by itself once initialised). */
export function PaddlePayLink({ environment, clientToken }: { environment: "sandbox" | "production"; clientToken: string }) {
  const t = useT();
  const paddle = useRef<Paddle | null>(null);
  const [txn, setTxn] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "done" | "error">("loading");

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("_ptxn");
    const valid = id && /^txn_[a-z0-9]{10,64}$/i.test(id) ? id : null;
    setTxn(valid);
    if (!valid) { setState("ready"); return; }
    initializePaddle({
      environment,
      token: clientToken,
      eventCallback: (e) => { if (e.name === "checkout.completed") setState("done"); },
    })
      .then((p) => { paddle.current = p ?? null; setState(p ? "ready" : "error"); })
      .catch(() => setState("error"));
  }, [environment, clientToken]);

  if (state === "done") return <p role="status" className="rounded-lg bg-success-bg px-4 py-3 text-sm text-success">{t("billing.pay.done")}</p>;
  if (!txn && state !== "loading") return <p className="text-sm text-text-muted">{t("billing.pay.missing")}</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-text-muted">{t("billing.pay.body")}</p>
      <button type="button" disabled={state !== "ready" || !paddle.current || !txn}
        onClick={() => { if (paddle.current && txn) paddle.current.Checkout.open({ transactionId: txn }); }}
        className="apx-btn apx-btn-pill min-h-10 px-5 text-sm disabled:opacity-60">{t("billing.pay.open")}</button>
      {state === "error" && <p role="alert" className="text-sm text-danger">{t("billing.err.checkout")}</p>}
    </div>
  );
}
