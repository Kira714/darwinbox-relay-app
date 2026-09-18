import { z } from 'zod';
import type { Employee, Field } from './types.js';
export const descriptions: Record<Field, string> = {
  employee_id: 'Employee ID. Unique staff identification number or personnel code.',
  full_name: 'Full name. Employee first and last name, complete legal name.',
  email: 'Email. Employee work email address or business email.',
  department: 'Department. Organizational team, division or business unit.',
  job_title: 'Job title. Employee role, designation, position or occupation.',
  start_date: 'Start date. Employee joining date, hire date or employment commencement date.',
  employment_status: 'Employment status. Active, inactive, terminated or on leave employee.',
};
export function validDate(v: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return (
    !Number.isNaN(d.valueOf()) &&
    d.toISOString().slice(0, 10) === v &&
    Number(v.slice(0, 4)) >= 1900 &&
    Number(v.slice(0, 4)) <= 2100
  );
}
export const validators = {
  employee_id: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[\p{L}\p{N}_-]+$/u, 'Use letters, digits, underscores or hyphens for an employee ID'),
  full_name: z.string().min(2).max(160),
  email: z.email().max(254),
  department: z.string().max(120),
  job_title: z.string().max(120),
  start_date: z.string().refine(validDate, 'Use a real date in YYYY-MM-DD format, year 1900–2100'),
  employment_status: z.enum(['active', 'inactive', 'on_leave']),
};
export const employeeSchema = z
  .object({
    employee_id: validators.employee_id,
    full_name: validators.full_name,
    email: validators.email,
    department: validators.department.optional(),
    job_title: validators.job_title.optional(),
    start_date: validators.start_date.optional(),
    employment_status: validators.employment_status.optional(),
  })
  .strict();
export const required: Field[] = ['employee_id', 'full_name', 'email'];
export function fieldError(field: Field, value: string) {
  if (!value && !required.includes(field)) return null;
  const result = validators[field].safeParse(value);
  return result.success ? null : result.error.issues[0].message;
}
export function errors(data: Employee) {
  return Object.keys(validators).flatMap((key) => {
    const field = key as Field;
    const error = fieldError(field, data[field] || '');
    return error ? [{ field, error }] : [];
  });
}
