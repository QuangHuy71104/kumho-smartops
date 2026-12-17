"use client";
import { useActionState } from "react";
export default function Lookup({ lookup }: { lookup: (previous: string, form: FormData) => Promise<string> }) {
  const [result, submit, pending] = useActionState(lookup, "");
  return (
    <>
      <form action={submit}>
        <label>
          Mã vận đơn
          <input name="code" required maxLength={19} />
        </label>
        <label>
          Số điện thoại gửi hoặc nhận
          <input name="phone" type="tel" required maxLength={32} />
        </label>
        <button disabled={pending}>Tra cứu</button>
      </form>
      <p role="status">{result}</p>
    </>
  );
}
