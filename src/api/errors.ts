import { ProblemDetail } from '../types/api';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: { field: string; message: string }[];

  constructor(problem: ProblemDetail) {
    super(problem.detail || problem.title || 'Request failed');
    this.status = problem.status;
    this.code = problem.code || 'INTERNAL_ERROR';
    this.fieldErrors = problem.errors || [];
  }
}
