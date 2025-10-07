
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { TypeAnimation } from 'react-type-animation';
import { cn } from '@/lib/utils';
import { useTranslations } from '@/lib/i18n'; // Import useTranslations
import { Loader2 } from 'lucide-react'; // For loading state

export default function Home() {
    const router = useRouter();
    // useTranslations can still be used if other parts of the page need translation
    // or to keep the i18nLoaded logic consistent for page rendering.
    const { t, isLoaded: i18nLoaded } = useTranslations();
    const [typingFinished, setTypingFinished] = useState(false);
    const [showSubheading, setShowSubheading] = useState(false); // Keep for sequence control
    const [sequenceKey, setSequenceKey] = useState(0); // To force re-render of TypeAnimation

    useEffect(() => {
        if (typingFinished) {
            router.push('/model');
        }
    }, [typingFinished, router]);

    // Re-trigger TypeAnimation when translations are loaded (or page initially loads)
    useEffect(() => {
        if (i18nLoaded) {
            setSequenceKey(prevKey => prevKey + 1);
        }
    }, [i18nLoaded]);

    if (!i18nLoaded) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen text-center px-4">
                <Loader2 className="h-12 w-12 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="flex flex-col items-center justify-center min-h-screen text-center px-4">
             <TypeAnimation
                key={sequenceKey}
                sequence={[
                    'Welcome to Litzee AI', // Directly use English string
                    1200,
                    () => {
                        setShowSubheading(true);
                    },
                    'Your personalized super intelligent assistant.', // Directly use English string
                    1500,
                    () => setTypingFinished(true),
                ]}
                wrapper="div"
                cursor={true}
                repeat={0}
                className="text-3xl sm:text-4xl md:text-5xl font-medium font-poppins mb-4 text-foreground neon-glow whitespace-pre-line"
             />
        </div>
    );
}

