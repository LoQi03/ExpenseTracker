/** AD-9: RFC 9457 problem+json hibaválasz. */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  errors?: { path: string; message: string }[];
  conflicts?: string[];
}

/** AD-9: lapozott lista válasz. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
