import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-[14px] border-0 bg-[#fbf8f5]/85 px-3.5 py-1.5 text-sm text-foreground shadow-[inset_0_1px_2px_rgba(70,50,40,0.05)] ring-1 ring-inset ring-[rgba(90,70,60,0.13)] transition-colors duration-200 outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground/80 focus-visible:ring-2 focus-visible:ring-[rgba(163,110,58,0.45)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-destructive/40 dark:bg-white/8 dark:text-foreground dark:ring-white/12 dark:focus-visible:ring-[rgba(224,164,106,0.5)]",
        className
      )}
      {...props}
    />
  )
}

export { Input }
