import { createContext, useContext, useState } from "react";
import { CustomerDialog } from "@/components/forms/CustomerDialog";
import { EventDialog } from "@/components/forms/EventDialog";
import { OrderDialog } from "@/components/forms/OrderDialog";

const Ctx = createContext(null);

export function QuickAddProvider({ children }) {
  const [state, setState] = useState({ type: null, props: {} });
  const open = (type, props = {}) => setState({ type, props });
  const close = (v) => !v && setState((s) => ({ ...s, type: null }));
  return (
    <Ctx.Provider value={open}>
      {children}
      <CustomerDialog open={state.type === "customer"} onOpenChange={close} {...state.props} />
      <EventDialog open={state.type === "event"} onOpenChange={close} {...state.props} />
      <OrderDialog open={state.type === "order"} onOpenChange={close} {...state.props} />
    </Ctx.Provider>
  );
}

export const useQuickAdd = () => useContext(Ctx);
