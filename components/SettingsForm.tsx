'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { updateProfile } from '@/lib/actions/profile';

const schema = z.object({
  displayName: z.string().max(50).optional(),
  bio: z.string().max(300).optional(),
});

type FormValues = z.infer<typeof schema>;

export default function SettingsForm({ initialDisplayName, initialBio }: { initialDisplayName: string; initialBio: string }) {
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { displayName: initialDisplayName, bio: initialBio },
  });

  const onSubmit = async (values: FormValues) => {
    setSaved(false);
    const result = await updateProfile(values);
    if (result?.error) {
      setError('root', { message: result.error });
      return;
    }
    setSaved(true);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div>
        <label htmlFor="displayName" className="mb-1 block font-bold">
          Display name
        </label>
        <input
          id="displayName"
          className="field"
          {...register('displayName')}
        />
      </div>
      <div>
        <label htmlFor="bio" className="mb-1 block font-bold">
          Bio
        </label>
        <textarea
          id="bio"
          rows={4}
          className="field"
          {...register('bio')}
        />
        {errors.bio && <p className="mt-1 font-semibold text-red-700 dark:text-red-400">{errors.bio.message}</p>}
      </div>
      {errors.root && <p className="font-semibold text-red-700 dark:text-red-400">{errors.root.message}</p>}
      {saved && <p role="status" className="font-semibold">Saved.</p>}
      <button
        type="submit"
        disabled={isSubmitting}
        className="btn btn-main"
      >
        {isSubmitting ? 'Saving…' : 'Save changes'}
      </button>
    </form>
  );
}
