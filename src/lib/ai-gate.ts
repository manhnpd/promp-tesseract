/**
 * Shared helper for AI endpoints to enforce plan-based feature gating.
 *
 * Usage in an API route:
 *
 *   const gate = await enforceModelGate(body.model);
 *   if (gate.response) return gate.response;  // 403/200
 *   const allowedModel = gate.model;          // use this for the LLM call
 *
 * - Anonymous (no session): only gemini-flash allowed, no upgrade prompt
 *   (just the existing IP rate limit applies).
 * - Free plan: only gemini-flash.
 * - Pro/Team plan: any model from the AIModel enum.
 */

import { NextResponse } from 'next/server';
import { getUserPlan, isModelAllowed } from '@/lib/repos/subscriptions';
import type { AIModel } from '@/lib/types';

export interface ModelGateResult {
  /** Set this on the response to short-circuit the request. */
  response?: NextResponse;
  /** The model the route should use. Falls back to gemini-flash for free/anonymous. */
  model: AIModel;
}

export async function enforceModelGate(
  requested: AIModel | undefined,
  authenticatedUserId?: number,
): Promise<ModelGateResult> {
  // Default to gemini-flash if not specified
  const desired: AIModel = requested ?? 'gemini-flash';

  // API routes authenticated by an API key can pass the resolved user ID.
  // Cookie-authenticated routes continue to use the session lookup below.
  let userId = authenticatedUserId;
  if (userId === undefined) {
    const { dataGetUser } = await import('@/lib/data');
    const user = await dataGetUser();
    userId = user ? Number(user.id) : undefined;
  }

  // For anonymous users, just enforce gemini-flash silently (no upgrade nag
  // — they're not logged in and might sign up later).
  if (userId === undefined) {
    if (desired === 'gemini-flash') {
      return { model: 'gemini-flash' };
    }
    return {
      model: 'gemini-flash',
      response: NextResponse.json(
        {
          error: 'login_required',
          message: 'Đăng nhập để sử dụng model này. Miễn phí với Gemini 2.5 Flash.',
          upgradeUrl: '/signup',
        },
        { status: 401 },
      ),
    };
  }

  const plan = await getUserPlan(userId);
  if (!isModelAllowed(plan, desired)) {
    return {
      model: 'gemini-flash',
      response: NextResponse.json(
        {
          error: 'model_locked',
          message: `Model này chỉ dành cho gói Pro/Team. Bạn đang dùng gói ${plan.toUpperCase()}.`,
          currentPlan: plan,
          requestedModel: desired,
          allowedModels:
            plan === 'free' ? ['gemini-flash'] : ['claude-haiku', 'gpt-4o-mini', 'gemini-flash'],
          upgradeUrl: '/pricing',
        },
        { status: 403 },
      ),
    };
  }

  return { model: desired };
}