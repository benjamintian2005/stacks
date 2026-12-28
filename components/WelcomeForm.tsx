'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { createProfile } from '@/lib/actions/profile';

const schema = z.object({
  username: z
    .string()
    .min(3, 'At least 3 characters')
    .max(20, 'At most 20 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Letters, numbers, and underscores only'),
  displayName: z.string().max(50).optional(),
});

type FormValues = z.infer<typeof schema>;

export default function WelcomeForm() {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    const result = await createProfile(values);
    if (result?.error) {
      setError('username', { message: result.error });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div>
        <label htmlFor="username" className="mb-1 block font-bold">
          Username
        </label>
        <input
          id="username"
          autoComplete="off"
          className="field"
          {...register('username')}
        />
        {errors.username && <p className="mt-1 font-semibold text-red-700 dark:text-red-400">{errors.username.message}</p>}
      </div>
      <div>
        <label htmlFor="displayName" className="mb-1 block font-bold">
          Display name (optional)
        </label>
        <input
          id="displayName"
          className="field"
          {...register('displayName')}
        />
      </div>
      <button
        type="submit"
        disabled={isSubmitting}
        className="btn btn-main w-full"
      >
        {isSubmitting ? 'Saving…' : 'Continue'}
      </button>
    </form>
  );
}
