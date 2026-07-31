import React, { useState, useEffect, useRef } from 'react';
import Editor from '@monaco-editor/react';
import { Play, Download, Upload, Settings } from 'lucide-react';

const CodeEditor = ({ socket, interviewId, onExecuteCode, isExecuting, codeOutput }) => {
  const [code, setCode] = useState('');
  const [language, setLanguage] = useState('javascript');
  const [input, setInput] = useState('');
  const [editorHeight, setEditorHeight] = useState('60vh');
  const [showOutput, setShowOutput] = useState(true);
  const [showInput, setShowInput] = useState(false);
  const editorRef = useRef(null);

  const languages = [
    { value: 'javascript', label: 'JavaScript', extension: '.js' },
    { value: 'python', label: 'Python', extension: '.py' },
    { value: 'java', label: 'Java', extension: '.java' },
    { value: 'cpp', label: 'C++', extension: '.cpp' },
    { value: 'csharp', label: 'C#', extension: '.cs' },
    { value: 'php', label: 'PHP', extension: '.php' },
    { value: 'ruby', label: 'Ruby', extension: '.rb' },
    { value: 'go', label: 'Go', extension: '.go' },
    { value: 'rust', label: 'Rust', extension: '.rs' },
    { value: 'swift', label: 'Swift', extension: '.swift' }
  ];

  const defaultCode = {
    javascript: `// JavaScript code
function helloWorld() {
    console.log("Hello, World!");
}

helloWorld();`,
    python: `# Python code
def hello_world():
    print("Hello, World!")

hello_world()`,
    java: `// Java code
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, World!");
    }
}`,
    cpp: `// C++ code
#include <iostream>

int main() {
    std::cout << "Hello, World!" << std::endl;
    return 0;
}`,
    csharp: `// C# code
using System;

class Program {
    static void Main() {
        Console.WriteLine("Hello, World!");
    }
}`,
    php: `<?php
// PHP code
function helloWorld() {
    echo "Hello, World!";
}

helloWorld();
?>`,
    ruby: `# Ruby code
def hello_world
  puts "Hello, World!"
end

hello_world`,
    go: `// Go code
package main

import "fmt"

func main() {
    fmt.Println("Hello, World!")
}`,
    rust: `// Rust code
fn main() {
    println!("Hello, World!");
}`,
    swift: `// Swift code
func helloWorld() {
    print("Hello, World!")
}

helloWorld()`
  };

  useEffect(() => {
    setCode(defaultCode[language]);
  }, [language]);

  useEffect(() => {
    if (socket) {
      // Emit code changes to other participants
      const timeoutId = setTimeout(() => {
        socket.emit('code-change', {
          interviewId,
          code,
          language
        });
      }, 1000);

      return () => clearTimeout(timeoutId);
    }
  }, [code, language, socket, interviewId]);

  const handleEditorDidMount = (editor, monaco) => {
    editorRef.current = editor;
  };

  const handleCodeChange = (value) => {
    setCode(value);
  };

  const handleExecute = () => {
    if (code.trim()) {
      onExecuteCode(code, language);
    }
  };

  const handleDownload = () => {
    const element = document.createElement('a');
    const file = new Blob([code], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = `code${languages.find(l => l.value === language)?.extension || '.txt'}`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const handleUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setCode(e.target.result);
      };
      reader.readAsText(file);
    }
  };

  const getLanguageLabel = (value) => {
    return languages.find(l => l.value === value)?.label || value;
  };

  return (
    <div className="flex flex-col h-full bg-gray-900">
      {/* Toolbar */}
      <div className="bg-gray-800 p-4 flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="bg-gray-700 text-white px-3 py-2 rounded-md border border-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {languages.map(lang => (
              <option key={lang.value} value={lang.value}>
                {lang.label}
              </option>
            ))}
          </select>
          
          <button
            onClick={handleExecute}
            disabled={isExecuting}
            className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
          >
            <Play className="w-4 h-4" />
            <span>{isExecuting ? 'Executing...' : 'Run Code'}</span>
          </button>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setShowInput(!showInput)}
            className="bg-gray-700 text-white px-3 py-2 rounded-md hover:bg-gray-600"
          >
            {showInput ? 'Hide' : 'Show'} Input
          </button>
          
          <button
            onClick={() => setShowOutput(!showOutput)}
            className="bg-gray-700 text-white px-3 py-2 rounded-md hover:bg-gray-600"
          >
            {showOutput ? 'Hide' : 'Show'} Output
          </button>
          
          <label className="bg-gray-700 text-white px-3 py-2 rounded-md hover:bg-gray-600 cursor-pointer">
            <Upload className="w-4 h-4 inline mr-2" />
            Upload
            <input
              type="file"
              accept=".js,.py,.java,.cpp,.cs,.php,.rb,.go,.rs,.swift,.txt"
              onChange={handleUpload}
              className="hidden"
            />
          </label>
          
          <button
            onClick={handleDownload}
            className="bg-gray-700 text-white px-3 py-2 rounded-md hover:bg-gray-600 flex items-center space-x-2"
          >
            <Download className="w-4 h-4" />
            <span>Download</span>
          </button>
        </div>
      </div>

      {/* Input Section */}
      {showInput && (
        <div className="bg-gray-800 border-b border-gray-700 p-4">
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Input (stdin)
          </label>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Enter input for your program..."
            className="w-full h-20 bg-gray-700 text-white p-3 rounded-md border border-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
        </div>
      )}

      {/* Code Editor */}
      <div className="flex-1">
        <Editor
          height={editorHeight}
          language={language}
          value={code}
          onChange={handleCodeChange}
          onMount={handleEditorDidMount}
          theme="vs-dark"
          options={{
            minimap: { enabled: false },
            fontSize: 14,
            lineNumbers: 'on',
            roundedSelection: false,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            wordWrap: 'on',
            folding: true,
            lineDecorationsWidth: 10,
            lineNumbersMinChars: 3,
            glyphMargin: true,
            useTabStops: false,
            tabSize: 2,
            insertSpaces: true,
            detectIndentation: true,
            trimAutoWhitespace: true,
            largeFileOptimizations: true,
            suggest: {
              showKeywords: true,
              showSnippets: true,
              showClasses: true,
              showFunctions: true,
              showVariables: true,
              showModules: true,
              showProperties: true,
              showEvents: true,
              showOperators: true,
              showUnits: true,
              showValues: true,
              showConstants: true,
              showEnums: true,
              showEnumMembers: true,
              showColors: true,
              showFiles: true,
              showReferences: true,
              showFolders: true,
              showTypeParameters: true,
              showWords: true
            }
          }}
        />
      </div>

      {/* Output Section */}
      {showOutput && (
        <div className="bg-gray-800 border-t border-gray-700 p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-lg font-medium text-gray-300">Output</h3>
            <div className="flex items-center space-x-2">
              {codeOutput && (
                <span className={`text-sm px-2 py-1 rounded ${
                  codeOutput.success ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
                }`}>
                  {codeOutput.success ? 'Success' : 'Error'}
                </span>
              )}
            </div>
          </div>
          
          <div className="bg-gray-900 p-4 rounded-md min-h-[100px] max-h-[200px] overflow-y-auto">
            {codeOutput ? (
              <div className="space-y-2">
                {codeOutput.output && (
                  <div>
                    <span className="text-green-400 font-mono">Output:</span>
                    <pre className="text-white font-mono text-sm mt-1 whitespace-pre-wrap">
                      {codeOutput.output}
                    </pre>
                  </div>
                )}
                
                {codeOutput.error && (
                  <div>
                    <span className="text-red-400 font-mono">Error:</span>
                    <pre className="text-red-300 font-mono text-sm mt-1 whitespace-pre-wrap">
                      {codeOutput.error}
                    </pre>
                  </div>
                )}
                
                {codeOutput.executionTime && (
                  <div className="text-gray-400 text-sm">
                    Execution time: {codeOutput.executionTime}ms
                  </div>
                )}
                
                {codeOutput.memory && (
                  <div className="text-gray-400 text-sm">
                    Memory used: {codeOutput.memory}KB
                  </div>
                )}
              </div>
            ) : (
              <div className="text-gray-500 font-mono text-sm">
                Run your code to see the output here...
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CodeEditor;
