package org.orthodox.universel.showcase.worker;

import org.beanplanet.core.io.resource.StringResource;
import org.beanplanet.messages.domain.Message;
import org.orthodox.universel.Universel;
import org.orthodox.universel.ast.Node;
import org.orthodox.universel.ast.TokenImage;
import org.orthodox.universel.compiler.CompiledUnit;
import org.orthodox.universel.exec.AccessibleTypes;
import org.orthodox.universel.exec.TypedValue;

import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Runs a script, with an optional binding, and describes what happened as the API's evaluation response
 * (docs/design.md): its status, the result's static type and {@link ValueTree}, what it printed, its compilation
 * messages with their positions in the script, and any runtime error with the script line it came from.
 */
public final class Evaluator {
    /** At most this much of what a script prints is kept. */
    public static final int MAX_PRINTED = 1 << 20;

    private static final Pattern LINE_AND_COLUMN = Pattern.compile("line (\\d+), column (\\d+)");
    private static final Pattern LINE_ONLY = Pattern.compile("\\(line (\\d+)\\)");

    /** A failed binding: the response says why. */
    private static final Object NO_BINDING = new Object();

    /**
     * The response for the script, run with the binding: any Universel expression, whose value is bound (blank, or a
     * value of null, for none). A map's keys are the script's names; any other object's properties and methods are.
     */
    public Map<String, Object> evaluate(final String script, final String bindingExpression) {
        final Map<String, Object> response = new LinkedHashMap<>();
        final Capture capture = new Capture();
        try {
            Object binding = null;
            if (bindingExpression != null && !bindingExpression.isBlank()) {
                binding = binding(bindingExpression, response);
                if (binding == NO_BINDING) return response;      // binding-error, described in the response
            }
            run(script == null ? "" : script, binding, response);
            return response;
        } finally {
            response.put("printed", capture.close());
        }
    }

    /** The binding expression's value (null for none), or {@link #NO_BINDING} with the response saying why. */
    private Object binding(final String expression, final Map<String, Object> response) {
        final CompiledUnit<?> unit;
        try {
            unit = Universel.uncached().compile(expression);
        } catch (RuntimeException | LinkageError e) {
            failed(response, "binding-error", "binding", e);
            return NO_BINDING;
        }
        final List<Map<String, Object>> messages = messages(unit, "binding");
        if (!messages.isEmpty()) response.put("messages", messages);
        if (unit.hasErrors()) {
            response.put("status", "binding-error");
            return NO_BINDING;
        }
        final Object value;
        try {
            value = Universel.uncached().execute(Object.class, unit);
        } catch (Throwable t) {                                   // the binding expression's own failure
            failed(response, "binding-error", "binding", t);
            return NO_BINDING;
        }
        response.put("bindingType", value == null ? "null" : ValueTree.typeName(value.getClass()));
        if (!(value instanceof Map<?, ?> map)) return value;
        final Map<String, Object> names = new LinkedHashMap<>();  // a map's keys are names
        for (Map.Entry<?, ?> entry : map.entrySet()) names.put(String.valueOf(entry.getKey()), entry.getValue());
        return names;
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private void run(final String script, final Object binding, final Map<String, Object> response) {
        final Universel universel = Universel.uncached();
        final long compileStart = System.nanoTime();
        final CompiledUnit unit;
        try {
            unit = binding == null ? universel.compile(script)
                    : universel.compile(new StringResource(script),
                                        (Class) AccessibleTypes.nearestAccessibleType(binding.getClass()), binding);
        } catch (RuntimeException | LinkageError e) {
            failed(response, "internal-error", "script", e);
            return;
        } finally {
            response.put("compileMs", millisSince(compileStart));
        }
        final List<Map<String, Object>> messages = new ArrayList<>();
        if (response.get("messages") instanceof List<?> bindingMessages) messages.addAll((List<Map<String, Object>>) bindingMessages);
        messages.addAll(messages(unit, "script"));
        response.put("messages", messages);
        if (unit.hasErrors()) {
            response.put("status", "compile-error");
            return;
        }
        response.put("staticType", staticType(unit.getResultType()));

        final long runStart = System.nanoTime();
        final TypedValue result;
        try {
            result = universel.executeWithResult(Object.class, unit, binding);
        } catch (Throwable t) {                                   // the script's own failure, whatever it is
            response.put("runMs", millisSince(runStart));
            failed(response, "runtime-error", "script", t);
            return;
        }
        response.put("runMs", millisSince(runStart));
        response.put("status", "ok");
        if (result.getValueType() != null) response.put("staticType", staticType(result.getValueType()));
        response.put("value", ValueTree.of(result.getValue()));
    }

    /** The compiler's type for the result, named without packages. */
    static String staticType(final Object type) {
        if (type instanceof org.orthodox.universel.ast.Type universelType
            && String.valueOf(type).matches("[\\w.$]+@[0-9a-f]+")) {          // a type without a name of its own
            final Class<?> typeClass = universelType.getTypeClass();
            return typeClass != null ? ValueTree.typeName(typeClass) : universelType.getSimpleName();
        }
        return ValueTree.typeName(type);
    }

    private static <T> T failed(final Map<String, Object> response, final String status, final String source,
                                final Throwable t) {
        response.put("status", status);
        response.put("error", error(t, source));
        return null;
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Messages and errors
    // ---------------------------------------------------------------------------------------------------------------

    private static List<Map<String, Object>> messages(final CompiledUnit<?> unit, final String source) {
        final List<Map<String, Object>> messages = new ArrayList<>();
        add(messages, unit.getMessages().getErrors(), "error", source);
        add(messages, unit.getMessages().getWarnings(), "warning", source);
        return messages;
    }

    private static void add(final List<Map<String, Object>> messages, final Collection<?> found, final String severity,
                            final String source) {
        if (found == null) return;
        for (Object o : found) {
            final Message m = (Message) o;
            messages.add(message(severity, m.getCode(), m.getRenderedMessage(), source, position(m)));
        }
    }

    private static Map<String, Object> message(final String severity, final String code, final String text,
                                               final String source, final int[] position) {
        final Map<String, Object> message = new LinkedHashMap<>();
        message.put("severity", severity);
        message.put("code", code);
        message.put("message", text);
        message.put("source", source);
        if (position != null) {
            message.put("line", position[0]);
            message.put("column", position[1]);
            message.put("endLine", position[2]);
            message.put("endColumn", position[3]);
        }
        return message;
    }

    /**
     * Where in the script a message is about: {start line, start column, end line, end column}, 1-based and inclusive,
     * or null when it does not say. The column is 0 when only the line is known.
     * <ol>
     *     <li>the message's AST node, which has a token image (most semantic errors);</li>
     *     <li>"line N, column M" in the message (syntax errors);</li>
     *     <li>"(line N)" in the message.</li>
     * </ol>
     */
    static int[] position(final Message message) {
        if (message.getRelatedObject() instanceof Node node) {
            final TokenImage image = node.getTokenImage();
            if (image != null && image.getStartLine() > 0) {
                final int endLine = Math.max(image.getEndLine(), image.getStartLine());
                final int endColumn = image.getEndLine() > 0 ? image.getEndColumn() : image.getStartColumn();
                return new int[] {image.getStartLine(), image.getStartColumn(), endLine, endColumn};
            }
        }
        final String text = String.valueOf(message.getRenderedMessage());
        final Matcher lineAndColumn = LINE_AND_COLUMN.matcher(text);
        if (lineAndColumn.find()) {
            final int line = Integer.parseInt(lineAndColumn.group(1));
            final int column = Integer.parseInt(lineAndColumn.group(2));
            return new int[] {line, column, line, column};
        }
        final Matcher lineOnly = LINE_ONLY.matcher(text);
        if (lineOnly.find()) {
            final int line = Integer.parseInt(lineOnly.group(1));
            return new int[] {line, 0, line, 0};
        }
        return null;
    }

    /** A thrown error: its class, message, the script line it came from, its causes and its stack (to the script). */
    static Map<String, Object> error(final Throwable t, final String source) {
        final Map<String, Object> error = new LinkedHashMap<>();
        error.put("exception", t.getClass().getName());
        error.put("message", t.getMessage());
        error.put("source", source);
        final Integer line = scriptLine(t);
        if (line != null) error.put("line", line);
        final List<Map<String, Object>> causes = new ArrayList<>();
        for (Throwable cause = t.getCause(); cause != null && cause != t && causes.size() < 10; cause = cause.getCause()) {
            final Map<String, Object> c = new LinkedHashMap<>();
            c.put("exception", cause.getClass().getName());
            c.put("message", cause.getMessage());
            causes.add(c);
            if (cause.getCause() == cause) break;
        }
        if (!causes.isEmpty()) error.put("causes", causes);
        error.put("stack", stack(t));
        return error;
    }

    /** The script line of the first frame in the script ({@code .uel}), through the causes, or null. */
    private static Integer scriptLine(final Throwable t) {
        for (Throwable c = t; c != null; c = c.getCause() == c ? null : c.getCause()) {
            for (StackTraceElement frame : c.getStackTrace()) {
                if (frame.getFileName() != null && frame.getFileName().endsWith(".uel") && frame.getLineNumber() > 0)
                    return frame.getLineNumber();
            }
        }
        return null;
    }

    /** The stack, down to where Universel called the script (the worker's own frames are of no interest). */
    private static List<String> stack(final Throwable t) {
        final List<String> stack = new ArrayList<>();
        for (StackTraceElement frame : t.getStackTrace()) {
            if (frame.getClassName().equals(Universel.class.getName()) && frame.getMethodName().equals("invokeMain")) break;
            if (frame.getClassName().startsWith(Evaluator.class.getPackageName())) break;
            stack.add(frame.toString());
            if (stack.size() >= 60) break;
        }
        return stack;
    }

    private static long millisSince(final long nanoStart) {
        return (System.nanoTime() - nanoStart) / 1_000_000;
    }

    // ---------------------------------------------------------------------------------------------------------------
    // What a script prints
    // ---------------------------------------------------------------------------------------------------------------

    /** Captures System.out and System.err (where println goes) until closed, up to {@link #MAX_PRINTED} bytes. */
    private static final class Capture {
        private final PrintStream previousOut = System.out;
        private final PrintStream previousErr = System.err;
        private final ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        private boolean overflowed;

        Capture() {
            final PrintStream stream = new PrintStream(new OutputStream() {
                @Override public void write(final int b) {
                    write(new byte[] {(byte) b}, 0, 1);
                }

                @Override public void write(final byte[] b, final int off, final int len) {
                    synchronized (bytes) {
                        final int room = MAX_PRINTED - bytes.size();
                        if (room < len) overflowed = true;
                        if (room > 0) bytes.write(b, off, Math.min(room, len));
                    }
                }
            }, true, StandardCharsets.UTF_8);
            System.setOut(stream);
            System.setErr(stream);
        }

        String close() {
            System.out.flush();
            System.setOut(previousOut);
            System.setErr(previousErr);
            synchronized (bytes) {
                final String text = bytes.toString(StandardCharsets.UTF_8);
                return overflowed ? text + "\n… (output cut at " + MAX_PRINTED + " bytes)" : text;
            }
        }
    }
}
