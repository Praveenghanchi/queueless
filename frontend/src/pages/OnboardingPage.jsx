import { ArrowRight, Globe, MapPin, Store, Tag } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout';
import { useAuth } from '../hooks/useAuth';
import { extractErrorMessage, extractFieldErrors } from '../utils/errors';

const CATEGORIES = [
  'Clinic / Healthcare',
  'Salon & Spa',
  'Bank & Finance',
  'Government / Civic',
  'Retail & Service Center',
  'Restaurant & Cafe',
  'Other',
];

const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

function slugifyClient(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export default function OnboardingPage() {
  const { user, onboardBusiness, logout } = useAuth();
  const navigate = useNavigate();

  const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const timezoneOptions = COMMON_TIMEZONES.includes(detectedTz)
    ? COMMON_TIMEZONES
    : [detectedTz, ...COMMON_TIMEZONES];

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [address, setAddress] = useState('');
  const [timezone, setTimezone] = useState(detectedTz);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const handleNameChange = (e) => {
    const nextName = e.target.value;
    setName(nextName);
    if (!slugTouched) {
      setSlug(slugifyClient(nextName));
    }
  };

  const handleSlugChange = (e) => {
    setSlugTouched(true);
    setSlug(slugifyClient(e.target.value));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      await onboardBusiness({
        name,
        ...(slug ? { slug } : {}),
        category,
        address,
        timezone,
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to complete business onboarding'));
      setFieldErrors(extractFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Set up your workspace"
      subtitle={`Signed in as ${user?.email}. Configure your business location and public QR slug.`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="businessName" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
            Business name
          </label>
          <div className="relative mt-1.5">
            <Store className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              id="businessName"
              name="businessName"
              type="text"
              required
              value={name}
              onChange={handleNameChange}
              placeholder="Sunrise Dental Clinic"
              className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          {fieldErrors.name?.[0] && (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.name[0]}</p>
          )}
        </div>

        <div>
          <label htmlFor="slug" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
            Public queue URL slug
          </label>
          <div className="mt-1.5 flex rounded-xl border border-slate-300 shadow-sm focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
            <span className="inline-flex items-center rounded-l-xl border-r border-slate-200 bg-slate-50 px-3 font-mono text-xs font-semibold text-slate-500">
              /b/
            </span>
            <input
              id="slug"
              name="slug"
              type="text"
              required
              value={slug}
              onChange={handleSlugChange}
              placeholder="sunrise-dental-clinic"
              className="w-full rounded-r-xl px-3 py-2.5 font-mono text-sm text-slate-900 outline-none"
            />
          </div>
          {fieldErrors.slug?.[0] ? (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.slug[0]}</p>
          ) : (
            <p className="mt-1 text-xs text-slate-500">
              Customers scan QR codes pointing to this unique address.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="category" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
            Category
          </label>
          <div className="relative mt-1.5">
            <Tag className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <select
              id="category"
              name="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="address" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
            Address <span className="font-normal normal-case text-slate-400">(optional)</span>
          </label>
          <div className="relative mt-1.5">
            <MapPin className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              id="address"
              name="address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="120 Main St, Suite 200"
              className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        </div>

        <div>
          <label htmlFor="timezone" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
            Local Timezone
          </label>
          <div className="relative mt-1.5">
            <Globe className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <select
              id="timezone"
              name="timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              {timezoneOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-violet-600 px-4 py-3 text-sm font-bold text-white shadow-glow transition hover:opacity-95 disabled:opacity-60"
        >
          <span>{submitting ? 'Launching workspace...' : 'Launch QueueLess workspace'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={logout}
          className="text-xs font-medium text-slate-500 hover:text-slate-700"
        >
          Sign out and use another account
        </button>
      </div>
    </AuthLayout>
  );
}
