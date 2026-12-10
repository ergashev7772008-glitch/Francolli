import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Kutilmagan xatolik yuz berdi.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF9F7] px-6 py-12">
          <div className="w-full max-w-md border border-stone-200 bg-white p-8">
            <p className="text-xs font-medium uppercase tracking-widest text-stone-500">
              Tizim xabari
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-stone-900">
              Sahifani yuklashda muammo yuz berdi
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-stone-600">
              Iltimos, sahifani qayta yuklang yoki bir ozdan so‘ng qayta urinib ko‘ring.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center justify-center bg-[#141413] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-stone-800"
            >
              Sahifani yangilash
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
