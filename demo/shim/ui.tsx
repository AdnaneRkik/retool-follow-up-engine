// Small stand-ins for the shadcn components that Retool ships with.
import { createContext, useContext, useState } from 'react';
const cx = (...names: (string | undefined)[]) => names.filter(Boolean).join(' ');
const field = 'w-full rounded-md border border-border bg-card px-3 py-2 text-base text-foreground';

export const Button = ({ variant, size, className, type = 'button', ...rest }: any) => (
  <button type={type} className={cx('cursor-pointer whitespace-nowrap rounded-md border px-3 py-1.5 text-sm font-medium disabled:opacity-60',
    variant === 'outline' ? 'border-border bg-card text-foreground hover:bg-muted' : 'border-primary bg-primary text-white hover:bg-foreground', className)} {...rest} />
);
export const Input = ({ className, ...rest }: any) => <input className={cx(field, className)} {...rest} />;
export const Textarea = ({ className, ...rest }: any) => <textarea className={cx(field, className)} {...rest} />;

export const Table = ({ children, className }: any) => <div className="overflow-x-auto"><table className={cx('w-full text-sm', className)}>{children}</table></div>;
export const TableHeader = (props: any) => <thead {...props} />;
export const TableBody = (props: any) => <tbody {...props} />;
export const TableRow = ({ className, ...rest }: any) => <tr className={cx('border-b border-border', className)} {...rest} />;
export const TableHead = ({ className, ...rest }: any) => <th className={cx('px-3 py-2 font-medium text-muted-foreground', className?.includes('text-right') ? '' : 'text-left', className)} {...rest} />;
export const TableCell = ({ className, ...rest }: any) => <td className={cx('px-3 py-3 align-middle', className)} {...rest} />;

const Current = createContext<any>(null);
export const Tabs = ({ defaultValue, children }: any) => <Current.Provider value={useState(defaultValue)}>{children}</Current.Provider>;
export const TabsList = (props: any) => <div role="tablist" className="inline-flex max-w-full overflow-x-auto rounded-md bg-muted p-1" {...props} />;
export const TabsTrigger = ({ value, ...rest }: any) => {
  const [current, setCurrent] = useContext(Current);
  return <button type="button" role="tab" aria-selected={current === value} onClick={() => setCurrent(value)}
    className={cx('cursor-pointer whitespace-nowrap rounded px-3 py-1.5 text-sm font-medium', current === value ? 'bg-card text-foreground' : 'bg-transparent text-muted-foreground')} {...rest} />;
};
export const TabsContent = ({ value, ...rest }: any) => (useContext(Current)[0] === value ? <div role="tabpanel" {...rest} /> : null);
