import { useRef } from "react";

// A double tap on "Send" arrives before the button is drawn as disabled, and
// used to store two enquiries. The second tap is ignored until the first has
// been answered: sendOnce((done) => submit.mutate(x, { onSettled: done })).
export function useSendOnce() {
  const busy = useRef(false);
  return (send: (done: () => void) => void) => {
    if (busy.current) return;
    busy.current = true;
    send(() => {
      busy.current = false;
    });
  };
}
