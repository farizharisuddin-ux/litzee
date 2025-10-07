'use client';

import Image from 'next/image';
import { Video, Paperclip, SendHorizonal, X, ArrowLeft, AlertCircle, Mic } from 'lucide-react'; // Import ArrowLeft, AlertCircle, Mic
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { toast } from '@/hooks/use-toast';
import { useState, useRef, useEffect, type ChangeEvent } from 'react';
import { chatWithAi, type ChatWithAiInput, type ChatWithAiOutput } from '@/ai/flows/chat-with-ai'; // Adjust path as needed
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useRouter } from 'next/navigation'; // Import useRouter
import { type Campaign } from '@/types/campaign'; // Import Campaign type
import Link from 'next/link'; // Import Link for ad redirection
import { cn } from '@/lib/utils'; // Import cn for conditional classes

interface Message {
    id: string;
    sender: 'user' | 'ai';
    text: string;
    mediaUrl?: string; // For displaying uploaded media in chat
    mediaType?: string; // e.g., 'image/png', 'application/pdf'
    isStreaming?: boolean; // Indicate if the AI response is streaming
}

interface ChatInterfaceProps {
    aiName: string;
    aiAvatarUrl: string; // This should now be the FULL Data URI
    aiModelId: string; // Expect model ID
    userId: string; // Expect user ID
    aiPersonality: string; // Add personality
    userName: string; // Add user name for AI
}

// Function to convert File to Data URI
const fileToDataUri = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
};

// Mock function to get a live popup ad - Replace with actual data fetching logic
async function getLivePopupAd(): Promise<Campaign | null> {
    await new Promise(resolve => setTimeout(resolve, 50));
    const mockLiveAds: Campaign[] = [
         { id: 'ad-pop-1', name: 'Example Popup Ad 1', status: 'live', impressions: 12000, budget: 600, currency: 'USD', duration: 'ongoing', redirectUrl: 'https://example.com/popup1', targetAge: [18, 65], targetCountry: ['WORLDWIDE'], excludedCountries: [], footerBannerUrl: '', popupImageUrl: 'https://picsum.photos/seed/popupad_liveG1/360/640', createdAt: new Date() },
         { id: 'ad-pop-2', name: 'Example Popup Ad 2', status: 'live', impressions: 8000, budget: 300000, currency: 'IDR', duration: '2 weeks', redirectUrl: 'https://example.com/popup2', targetAge: [20, 50], targetCountry: ['ID'], excludedCountries: [], footerBannerUrl: '', popupImageUrl: 'https://picsum.photos/seed/popupad_liveG2/360/640', createdAt: new Date() },
    ];
    const liveAds = mockLiveAds.filter(ad => ad.status === 'live' && ad.popupImageUrl);
    if (liveAds.length === 0) return null;
    return liveAds[Math.floor(Math.random() * liveAds.length)];
}


export function ChatInterface({ aiName, aiAvatarUrl, aiModelId, userId, aiPersonality, userName }: ChatInterfaceProps) { // Add aiPersonality, userName
    const [messages, setMessages] = useState<Message[]>([]);
    const [inputValue, setInputValue] = useState('');
    const [isSending, setIsSending] = useState(false);
    const [attachedFile, setAttachedFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [popupAd, setPopupAd] = useState<Campaign | null>(null); // State for the popup ad data
    const [isPopupVisible, setIsPopupVisible] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const scrollAreaRef = useRef<HTMLDivElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const router = useRouter(); // Initialize router

    const [isRecording, setIsRecording] = useState(false);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]); // Scroll whenever messages update


    // Popup Timer Logic
     useEffect(() => {
        const showPopup = async () => {
            if (isPopupVisible) return; // Don't show if already visible

            const ad = await getLivePopupAd();
            if (ad) {
                console.log("[Popup Ad] Showing popup ad:", ad.id);
                setPopupAd(ad);
                setIsPopupVisible(true);
            } else {
                 console.log("[Popup Ad] No live popup ad found to display.");
                 setIsPopupVisible(false); // Ensure it's hidden if no ad
            }
        };

        // Set interval for subsequent popups
        const interval = setInterval(showPopup, 3 * 60 * 1000); // 3 minutes

        return () => {
             clearInterval(interval);
        };
     }, [isPopupVisible]); // Depend on isPopupVisible to prevent multiple fetches if already shown


    const handleVideoCallClick = () => {
        toast({
            title: "Coming Soon!",
            description: "AI video call feature will be available soon.",
        });
    };

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
             console.log("File selected:", file.name, file.type);
             setAttachedFile(file);
             if (file.type.startsWith('image/')) {
                 const reader = new FileReader();
                 reader.onloadend = () => {
                     setPreviewUrl(reader.result as string);
                 };
                 reader.readAsDataURL(file);
             } else {
                 setPreviewUrl(null);
             }
        }
    };

    const handleAttachClick = () => {
        fileInputRef.current?.click();
    };

     const removeAttachment = () => {
        setAttachedFile(null);
        setPreviewUrl(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleSend = async () => {
        const textToSend = inputValue.trim();
        const fileToSend = attachedFile;

        if (!textToSend && !fileToSend) return;

        setIsSending(true);
        setInputValue('');
        setAttachedFile(null);
        setPreviewUrl(null);
         if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }

        const userMessage: Message = {
            id: `user-${Date.now()}`,
            sender: 'user',
            text: textToSend,
            mediaUrl: fileToSend ? (previewUrl || URL.createObjectURL(fileToSend)) : undefined,
            mediaType: fileToSend?.type,
        };
        setMessages((prev) => [...prev, userMessage]);

        let mediaDataUri: string | undefined = undefined;
        if (fileToSend) {
             try {
                mediaDataUri = await fileToDataUri(fileToSend);
             } catch (error) {
                 console.error("Error converting file to data URI:", error);
                 toast({ variant: "destructive", title: "Error", description: "Could not process the attached file." });
                 setIsSending(false);
                 setMessages(prev => prev.slice(0, -1));
                 return;
             }
        }

        // Prepare input for the chat flow, including details passed from props
        const aiInput: ChatWithAiInput = {
            userId: userId,
            aiModelId: aiModelId,
            message: textToSend,
            mediaUrl: mediaDataUri,
            // Pass the details from props
            aiName: aiName,
            userName: userName,
            aiPersonality: aiPersonality,
            aiAvatarUrl: aiAvatarUrl, // Pass the FULL Data URI
        };

        try {
             console.log("[ChatInterface] Sending data to chatWithAi flow:", {
                 userId: aiInput.userId,
                 aiModelId: aiInput.aiModelId,
                 message: aiInput.message,
                 mediaUrl: aiInput.mediaUrl ? '[Data URI present]' : '[No media]',
                 aiName: aiInput.aiName,
                 userName: aiInput.userName,
                 aiPersonality: aiInput.aiPersonality,
                 aiAvatarUrl: aiInput.aiAvatarUrl ? '[Data URI present]' : '[No Avatar URI]', // Log presence of Data URI
             });

            // Mark the AI message as streaming
            const aiMessage: Message = {
                id: `ai-${Date.now()}`,
                sender: 'ai',
                text: '', // Initial empty text
                isStreaming: true,
            };
            setMessages((prev) => [...prev, aiMessage]);

            // Call the chatWithAi flow in streaming mode
            const { stream, response } = ai.generateStream({
                // Use details passed directly from client input
                model: 'googleai/gemini-2.0-flash',
                prompt: `You are ${aiName}, a personalized AI assistant.
                You must always address the user as ${userName}. Your defined personality is: ${aiPersonality}.

                Engage in conversation based on your personality and the user's message.

                ${mediaDataUri ? `The user has provided the following media content (analyze it if relevant to the message): {{media url=${mediaDataUri}}}` : ''}

                User message: ${textToSend}

                AI Response:`,

                config: {
                     //  maxOutputTokens: 2048, //  testing code, remove for prod
                },
            });

            let fullResponse = ''; // Accumulate the streaming response

            // Iterate over the stream
            for await (const chunk of stream) {
                fullResponse += chunk.text;
                 // Update the AI message with the new chunk
                 setMessages(prev => {
                     const updatedMessages = [...prev];
                     const streamingMessageIndex = updatedMessages.findIndex(m => m.id === aiMessage.id);
                     if (streamingMessageIndex !== -1) {
                         updatedMessages[streamingMessageIndex] = { ...updatedMessages[streamingMessageIndex], text: fullResponse };
                     }
                     return updatedMessages;
                 });
            }

            // Once the stream is complete, await the full response (if needed)
            await response;

            // Remove the streaming flag
            setMessages(prev => {
                const updatedMessages = [...prev];
                const streamingMessageIndex = updatedMessages.findIndex(m => m.id === aiMessage.id);
                if (streamingMessageIndex !== -1) {
                    updatedMessages[streamingMessageIndex] = { ...updatedMessages[streamingMessageIndex], isStreaming: false };
                }
                return updatedMessages;
            });

        } catch (error) {
            console.error("[ChatInterface] Error calling AI:", error);
            const errorMessageText = error instanceof Error ? error.message : "Failed to get response from AI.";
            const errorMessage: Message = {
                id: `error-${Date.now()}`,
                sender: 'ai',
                 // Make error message more informative
                 text: `Sorry, I encountered an error: ${errorMessageText}`,
            };
            setMessages((prev) => [...prev, errorMessage]);
            toast({
                variant: "destructive",
                title: "AI Error",
                description: errorMessageText,
            });
        } finally {
            setIsSending(false);
        }
    };

     const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
        setInputValue(event.target.value);
    };

    const handleKeyPress = (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter' && !isSending) {
            handleSend();
        }
    };

    const closePopup = () => {
        setIsPopupVisible(false);
        setPopupAd(null);
    }

    const handleBackClick = () => {
        router.push('/model');
    };

    const startRecording = () => {
        setIsRecording(true);
        // Start recording logic here (using browser's MediaRecorder API)
         toast({
             title: "Recording...",
             description: "Recording started. Tap the mic again to stop.",
         });
    };

    const stopRecording = () => {
        setIsRecording(false);
        // Stop recording logic here and process the audio
        toast({
            title: "Recording Stopped",
            description: "Processing audio...",
        });
    };

    return (
        <>
         {/* Popup Ad */}
            {isPopupVisible && popupAd && (
                <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
                    <div className="bg-card rounded-lg shadow-xl relative max-w-sm w-full aspect-[9/16] overflow-hidden">
                         {/* Close Button */}
                         <Button
                            variant="ghost"
                            size="icon"
                            className="absolute top-2 right-2 text-white bg-black/50 hover:bg-black/80 z-10 h-8 w-8 rounded-full"
                            onClick={closePopup} // Use the closePopup function
                            aria-label="Close Ad" // Add accessible label
                         >
                            <X className="h-5 w-5" />
                            <span className="sr-only">Close Ad</span>
                         </Button>

                        {/* Ad Content */}
                         <Link href={popupAd.redirectUrl} target="_blank" rel="noopener sponsored" className="block absolute inset-0">
                             <Image
                                src={popupAd.popupImageUrl}
                                alt={popupAd.name || 'Advertisement'}
                                layout="fill"
                                objectFit="cover"
                                data-ai-hint="advertisement banner vertical"
                             />
                         </Link>
                         <div className="absolute bottom-0 left-0 bg-gradient-to-t from-black/80 via-black/50 to-transparent p-4 w-full pointer-events-none">
                             <p className="text-white text-sm font-semibold">Advertisement</p>
                         </div>
                    </div>
                </div>
            )}

            {/* Chat Interface */}
            <div className="flex flex-col h-full">
                {/* Header */}
                <header className="flex items-center p-3 border-b border-border/60 bg-background/80 backdrop-blur-sm z-10 flex-shrink-0">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="mr-2 text-foreground hover:bg-accent hover:text-accent-foreground"
                        onClick={handleBackClick}
                    >
                        <ArrowLeft className="h-5 w-5" />
                        <span className="sr-only">Back to Models</span>
                    </Button>
                    <Avatar className="h-10 w-10 mr-3 border-2 border-accent">
                        {/* Use aiAvatarUrl directly, which should be the Data URI */}
                        <AvatarImage src={aiAvatarUrl} alt={aiName} data-ai-hint="ai avatar"/>
                        <AvatarFallback>{aiName.charAt(0).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <h2 className="font-semibold text-lg flex-1 truncate">{aiName}</h2>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="text-yellow-400 hover:text-yellow-300 hover:bg-yellow-900/20 ml-2"
                        onClick={handleVideoCallClick}
                    >
                        <Video className="h-5 w-5" />
                        <span className="sr-only">Video Call (Coming Soon)</span>
                    </Button>
                </header>

                {/* Messages Area */}
                 <ScrollArea className="flex-1 overflow-y-auto p-4" ref={scrollAreaRef}>
                    <div className="space-y-4">
                        {messages.map((message) => (
                            <div
                                key={message.id}
                                className={`flex ${message.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                            >
                                <div
                                    className={`max-w-[75%] rounded-lg px-4 py-2 shadow-md ${message.sender === 'user'
                                            ? 'bg-primary text-primary-foreground rounded-br-none' // Applied rounded corner adjustment
                                            : message.id.startsWith('error-')
                                                ? 'bg-destructive/20 border border-destructive/50 text-destructive-foreground rounded-bl-none' // Applied rounded corner adjustment
                                                : 'bg-card text-card-foreground rounded-bl-none' // Applied rounded corner adjustment
                                        }`}
                                >
                                     {message.mediaUrl && (
                                        <div className="mb-2">
                                            {message.mediaType?.startsWith('image/') ? (
                                                <Image
                                                    src={message.mediaUrl}
                                                    alt="Uploaded content"
                                                    width={200}
                                                    height={200}
                                                    className="rounded max-w-full h-auto object-contain"
                                                     data-ai-hint="user upload document image"
                                                />
                                            ) : message.mediaType === 'application/pdf' ? (
                                                <a href={message.mediaUrl} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline flex items-center gap-1">
                                                    <Paperclip className="w-4 h-4 inline" /> PDF Document
                                                </a>
                                             ) : (
                                                <a href={message.mediaUrl} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline flex items-center gap-1">
                                                    <Paperclip className="w-4 h-4 inline" /> Attached File
                                                </a>
                                             )}
                                        </div>
                                     )}
                                      {message.id.startsWith('error-') && <AlertCircle className="inline-block w-4 h-4 mr-1 mb-0.5 text-destructive" />}
                                    {message.text && <p className="text-sm whitespace-pre-wrap">{message.text}</p>}
                                     {message.isStreaming && <p className="text-sm italic">Thinking...</p>}
                                </div>
                            </div>
                        ))}
                    </div>
                     <div ref={messagesEndRef} />
                </ScrollArea>


                {/* Input Area */}
                 <div className="p-3 border-t border-border/60 bg-background/80 backdrop-blur-sm flex-shrink-0">
                     {attachedFile && (
                         <div className="mb-2 p-2 border border-dashed border-border rounded-md flex items-center justify-between bg-muted/30">
                             <div className="flex items-center gap-2 overflow-hidden">
                                {previewUrl && attachedFile.type.startsWith('image/') ? (
                                    <Image src={previewUrl} alt="Preview" width={32} height={32} className="rounded object-cover"/>
                                ) : (
                                     <Paperclip className="w-5 h-5 text-muted-foreground shrink-0" />
                                )}
                                <span className="text-sm text-muted-foreground truncate">{attachedFile.name}</span>
                             </div>
                             <Button variant="ghost" size="icon" onClick={removeAttachment} className="h-6 w-6 text-muted-foreground hover:text-destructive">
                                 <X className="h-4 w-4"/>
                             </Button>
                         </div>
                     )}
                    <div className="flex items-center gap-2">
                        <Button variant="ghost" size="icon" onClick={handleAttachClick} disabled={isSending}>
                            <Paperclip className="h-5 w-5" />
                            <span className="sr-only">Attach file</span>
                        </Button>
                         <Input
                            ref={fileInputRef}
                            type="file"
                            className="hidden"
                            onChange={handleFileChange}
                            accept="image/*,application/pdf,.doc,.docx"
                        />
                         <Button variant="ghost" size="icon" disabled={isSending || isRecording} onClick={isRecording ? stopRecording : startRecording}>
                             <Mic className="h-5 w-5" />
                             <span className="sr-only">{(isRecording) ? "Stop Recording" : "Record"}</span>
                         </Button>
                        <Input
                            type="text"
                            placeholder="Type your message..."
                            className="flex-1 bg-input border-border focus-visible:ring-primary"
                            value={inputValue}
                            onChange={handleInputChange}
                            onKeyPress={handleKeyPress}
                            disabled={isSending}
                        />
                        <Button size="icon" onClick={handleSend} disabled={isSending || (!inputValue.trim() && !attachedFile)} className="bg-primary hover:bg-primary/90 button-glow">
                            <SendHorizonal className="h-5 w-5" />
                            <span className="sr-only">Send message</span>
                        </Button>
                    </div>
                </div>
            </div>
        </>
    );
}

