
import React, { useState, useCallback } from 'react';
import { GeneratedRecord } from './types';
import { fetchPosts, fetchCommentsForPost } from './services/apiService';
import GeneratorForm from './components/GeneratorForm';
import ProgressBar from './components/ProgressBar';
import { FileJsonIcon } from './components/Icons';

const App: React.FC = () => {
    const [numRows, setNumRows] = useState<number>(1000000);
    const [isGenerating, setIsGenerating] = useState<boolean>(false);
    const [progress, setProgress] = useState<number>(0);
    const [statusMessage, setStatusMessage] = useState<string>('Ready to generate data.');
    const [error, setError] = useState<string | null>(null);

    const handleGenerate = useCallback(async () => {
        setIsGenerating(true);
        setError(null);
        setProgress(0);
        setStatusMessage('Fetching data templates...');

        try {
            const basePosts = await fetchPosts();
            const baseRecords: GeneratedRecord[] = await Promise.all(
                basePosts.map(async (post) => {
                    const comments = await fetchCommentsForPost(post.id);
                    return { ...post, comments };
                })
            );

            if (baseRecords.length === 0) {
                throw new Error("Failed to fetch template data from API.");
            }

            setStatusMessage('Starting data generation stream...');

            let generatedCount = 0;
            let currentPostId = 101; 
            let currentCommentId = 501;

            const stream = new ReadableStream({
                start(controller) {
                    const encoder = new TextEncoder();

                    function pushData() {
                        const CHUNK_SIZE = 5000;
                        let recordsInChunk = 0;

                        if (generatedCount === 0) {
                             controller.enqueue(encoder.encode('['));
                        }

                        while (recordsInChunk < CHUNK_SIZE && generatedCount < numRows) {
                            const template = baseRecords[generatedCount % baseRecords.length];
                            const newPostId = currentPostId++;
                            const newRecord: GeneratedRecord = {
                                ...template,
                                id: newPostId,
                                comments: template.comments.map(comment => ({
                                    ...comment,
                                    postId: newPostId,
                                    id: currentCommentId++
                                }))
                            };
                            
                            const prefix = (generatedCount === 0) ? '' : ',';
                            const jsonString = prefix + JSON.stringify(newRecord);
                            controller.enqueue(encoder.encode(jsonString));

                            generatedCount++;
                            recordsInChunk++;
                        }

                        const newProgress = Math.round((generatedCount / numRows) * 100);
                        setProgress(newProgress);
                        setStatusMessage(`Streaming... ${generatedCount.toLocaleString()} / ${numRows.toLocaleString()} records processed.`);

                        if (generatedCount < numRows) {
                            setTimeout(pushData, 0); // Yield to main thread for UI updates
                        } else {
                            controller.enqueue(encoder.encode(']'));
                            controller.close();
                        }
                    }
                    pushData();
                }
            });

            const response = new Response(stream, {
                headers: { 'Content-Type': 'application/json' },
            });

            const blob = await response.blob();
            
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `generated_data_${numRows}_records.json`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            
            setStatusMessage(`Successfully downloaded ${numRows.toLocaleString()} records.`);

        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
            setError(`Generation failed: ${errorMessage}`);
            setStatusMessage('Error occurred. Please try again.');
        } finally {
            setIsGenerating(false);
        }
    }, [numRows]);

    return (
        <div className="min-h-screen text-white flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8 font-sans">
            <div className="w-full max-w-2xl bg-gray-800 rounded-2xl shadow-2xl p-6 sm:p-8 space-y-6 transform transition-all duration-500">
                <header className="text-center space-y-2">
                    <div className="flex justify-center items-center gap-4">
                       <FileJsonIcon className="w-10 h-10 text-primary-400" />
                       <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                           Complex JSON Generator
                       </h1>
                    </div>
                    <p className="text-gray-400 max-w-md mx-auto">
                        Generate large, nested JSON files for your data engineering pipelines.
                    </p>
                </header>

                <main className="space-y-6">
                    <GeneratorForm
                        numRows={numRows}
                        setNumRows={setNumRows}
                        onGenerate={handleGenerate}
                        isGenerating={isGenerating}
                    />
                    
                    {isGenerating && (
                        <ProgressBar progress={progress} statusMessage={statusMessage} />
                    )}

                    {error && (
                        <div className="bg-red-900/50 border border-red-700 text-red-300 px-4 py-3 rounded-lg text-center">
                            <p>{error}</p>
                        </div>
                    )}

                    {!isGenerating && !error && progress === 100 && (
                        <div className="bg-gray-700/50 p-6 rounded-xl flex flex-col items-center text-center space-y-4">
                           <h3 className="text-xl font-semibold text-green-400">{statusMessage}</h3>
                           <p className="text-gray-300">Your file is ready. You can generate another file now.</p>
                        </div>
                    )}
                </main>
            </div>
             <footer className="text-center mt-8 text-gray-500 text-sm">
                <p>Built for data engineers by a world-class React engineer.</p>
            </footer>
        </div>
    );
};

export default App;
