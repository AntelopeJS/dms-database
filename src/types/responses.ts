export interface Position {
  x: number;
  y: number;
}

export interface SuccessResponse {
  success: boolean;
}

export interface ListResult<T> {
  items: T[];
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
}
