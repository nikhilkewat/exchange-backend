import { Injectable } from '@nestjs/common';
import { ApiResponse } from './response.interface';

@Injectable()
export class ResponseService {
  success<T>(
    data: T,
    message = 'Request successful',
    statusCode = 200,
  ): ApiResponse<T> {
    return {
      status: true,
      message,
      data,
      statusCode,
      meta: {
        timestamp: new Date().toISOString(),
      },
    };
  }

  error(
    message = 'Internal server error',
    statusCode = 500,
    data: any = null,
  ): ApiResponse<null> {
    return {
      status: false,
      message,
      data,
      statusCode,
      meta: {
        timestamp: new Date().toISOString(),
      },
    };
  }
}
