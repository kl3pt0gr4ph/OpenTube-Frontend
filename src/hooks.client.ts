import type { HandleClientError } from '@sveltejs/kit/hooks';
import { appErrorFor } from '#lib/loaders/pageError.ts';

export const handleError: HandleClientError = appErrorFor;
