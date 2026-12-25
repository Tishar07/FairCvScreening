import { useEffect, useRef, useState } from "react";

export function useDebouncedValue(value, delayMs = 300, onDebouncedChange = null) {
    const [debouncedValue, setDebouncedValue] = useState(value);
    const onDebouncedChangeRef = useRef(onDebouncedChange);

    useEffect(() => {
        onDebouncedChangeRef.current = onDebouncedChange;
    }, [onDebouncedChange]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedValue((prev) => {
                if (prev !== value) {
                    onDebouncedChangeRef.current?.(value);
                }
                return value;
            });
        }, delayMs);

        return () => clearTimeout(timer);
    }, [value, delayMs]);

    return debouncedValue;
}
