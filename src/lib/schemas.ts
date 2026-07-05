import { z } from 'zod';

export const SignupSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ').max(255),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').max(128),
  name: z.string().trim().max(80).optional().or(z.literal('')),
});

export const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

export const SavePromptSchema = z.object({
  original: z.string().min(1).max(8000),
  enhanced: z.string().min(1).max(16000),
  changes: z.array(z.object({ what: z.string(), why: z.string() })).max(20),
  quality: z.object({
    clarity: z.number().int().min(0).max(100),
    specificity: z.number().int().min(0).max(100),
    completeness: z.number().int().min(0).max(100),
    structure: z.number().int().min(0).max(100),
    effectiveness: z.number().int().min(0).max(100),
  }),
  model: z.string(),
  framework: z.string(),
  language: z.string(),
  persona: z.string().optional(),
  granularity: z.string().optional(),
  outputFormat: z.string().optional(),
  isPublic: z.boolean().optional().default(false),
  slug: z.string().optional(),
  tags: z.array(z.string().min(1).max(40)).max(10).optional(),
  folder: z.string().max(60).optional(),
});

export const RefineSchema = z.object({
  previousEnhanced: z.string().min(10).max(8000),
  previousOutput: z.string().min(1).max(16000),
  feedback: z.string().min(1).max(2000),
  language: z.enum(['vi', 'en']).default('vi'),
  model: z.string().optional(),
});

export const BatchItemSchema = z.object({
  original: z.string().min(1).max(4000),
  enhanced: z.string().optional(),
  changes: z.array(z.object({ what: z.string(), why: z.string() })).optional(),
  quality: z
    .object({
      clarity: z.number().int().min(0).max(100),
      specificity: z.number().int().min(0).max(100),
      completeness: z.number().int().min(0).max(100),
      structure: z.number().int().min(0).max(100),
      effectiveness: z.number().int().min(0).max(100),
    })
    .optional(),
  model: z.string().optional(),
  framework: z.string().optional(),
  language: z.string().optional(),
  persona: z.string().optional(),
  granularity: z.string().optional(),
  outputFormat: z.string().optional(),
});

export const BatchSchema = z.object({
  items: z.array(BatchItemSchema).min(1).max(50),
  publishAll: z.boolean().optional().default(false),
});

export const PageActionSchema = z.object({
  promptId: z.coerce.number().int().positive(),
  action: z.enum(['publish', 'unpublish', 'delete']),
});

export type SignupInput = z.infer<typeof SignupSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
export type SavePromptInput = z.infer<typeof SavePromptSchema>;
export type RefineInput = z.infer<typeof RefineSchema>;
export type BatchInput = z.infer<typeof BatchSchema>;
