export interface ApiResponse<T> {
  status: boolean;
  message: string;
  data?: T;
  statusCode: number;
  meta?: {
    timestamp: string;
    [key: string]: any;
  };
}
