import { ButtonHTMLAttributes, forwardRef } from 'react';
import { cn } from '@/lib/utils';
import { Spinner } from './Spinner';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading, children, disabled, ...props }, ref) => {
    const variants = {
      primary: 'border-white/85',
      secondary: 'border-white/40 opacity-90',
      danger: 'border-rose-500/80',
    };

    const sizes = {
      sm: 'text-xs px-4 py-2 min-h-[38px]',
      md: 'text-sm px-6 py-3 min-h-[46px]',
      lg: 'text-base px-8 py-3.5 min-h-[52px]',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(
          'btn-12 w-full sm:w-auto',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      >
        <span className="inline-flex items-center justify-center gap-2">
          {isLoading && <Spinner className="h-4 w-4" />}
          {children}
        </span>
      </button>
    );
  }
);
Button.displayName = 'Button';
