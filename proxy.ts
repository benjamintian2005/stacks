import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { isLocalMode } from '@/lib/local-mode';

const isPublicRoute = createRouteMatcher(['/sign-in(.*)', '/sign-up(.*)']);

export const proxy = isLocalMode
  ? () => NextResponse.next()
  : clerkMiddleware(
      async (auth, req) => {
        if (!isPublicRoute(req)) {
          await auth.protect();
        }
      },
      // Our own pages, not Clerk's hosted ones: leaving the site would drop a home-screen app into a browser view.
      { signInUrl: '/sign-in', signUpUrl: '/sign-up' },
    );

// Next only reads this under the name `config`. Static files have to stay outside the sign-in check,
// or a phone can't load the manifest and icon when adding Stacks to its home screen.
export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
