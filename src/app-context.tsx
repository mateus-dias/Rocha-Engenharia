import { createContext, useContext } from "react";
import { type State, type Row, type Kind } from "./domain/models";
export interface Context {
  state: State;
  user: Row;
  allowed: State;
  workId: string;
  setWorkId: (s: string) => void;
  open: (kind: Kind, row?: Row) => void;
  remove: (kind: Kind, row: Row) => void;
  executeDelete: (kind: Kind, row: Row) => Promise<void>;
  duplicate: (kind: Kind, row: Row) => void;
  documentAction: (data: Record<string, unknown>) => Promise<void>;
  adjust: (a: import("./domain/reprice").Adjustment) => Promise<void>;
  save: (kind: Kind, row: Row) => Promise<void>;
  notify: (s: string) => void;
  can: (s: string) => boolean;
  replace: (s: State) => Promise<void>;
}
export const AppContext = createContext<Context>(null!);
export const useApp = () => useContext(AppContext);
