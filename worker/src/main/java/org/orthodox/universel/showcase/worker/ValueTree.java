package org.orthodox.universel.showcase.worker;

import java.lang.reflect.Array;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.lang.reflect.RecordComponent;
import java.time.temporal.TemporalAccessor;
import java.time.temporal.TemporalAmount;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * A script's result as a tree the web app can lay out by kind (design D7): each node a map with
 * <ul>
 *     <li>{@code kind}: {@code null}, {@code scalar}, {@code string}, {@code list}, {@code set}, {@code array},
 *         {@code sequence} (other iterables, and streams and iterators, read here up to {@link #MAX_ITEMS}), {@code map}, {@code object} or {@code cycle};</li>
 *     <li>{@code type}: the value's class, simply named ({@code ArrayList}, {@code int[]});</li>
 *     <li>{@code text}: Universel's rendering of the value (as {@code ==>} in the documents), on the root and on
 *         leaves;</li>
 *     <li>{@code items} (lists, sets, arrays, sequences), {@code entries} ({@code {key, value}}, maps) or
 *         {@code fields} ({@code {name, value}}, records and script classes), and {@code size};</li>
 *     <li>{@code truncated}: true when items were left out ({@link #MAX_ITEMS} per collection, {@link #MAX_DEPTH}
 *         levels, {@link #MAX_NODES} in all).</li>
 * </ul>
 */
public final class ValueTree {
    public static final int MAX_ITEMS = 1_000;
    public static final int MAX_DEPTH = 8;
    public static final int MAX_NODES = 20_000;
    public static final int MAX_TEXT = 100_000;

    private final Set<Object> ancestors = Collections.newSetFromMap(new IdentityHashMap<>());
    private int nodes;

    private ValueTree() {}

    /** The tree of a value. */
    public static Map<String, Object> of(final Object value) {
        final Map<String, Object> root = new ValueTree().node(value, 0);
        root.putIfAbsent("text", text(value));
        return root;
    }

    /** Universel's rendering of a value: {@code String.valueOf}, arrays deeply. */
    public static String text(final Object value) {
        final String text = value != null && value.getClass().isArray()
                ? Arrays.deepToString(new Object[] {value}).replaceFirst("^\\[", "").replaceFirst("]$", "")
                : String.valueOf(value);
        return text.length() > MAX_TEXT ? text.substring(0, MAX_TEXT) + "…" : text;
    }

    /** The items taken from a stream or iterator, which can be read only once (and may never end). */
    private record Drained(String type, List<Object> items, boolean more) {
        static Drained of(final Iterator<?> iterator, final String type) {
            final List<Object> items = new ArrayList<>();
            while (items.size() < MAX_ITEMS && iterator.hasNext()) items.add(iterator.next());
            return new Drained(type, items, iterator.hasNext());
        }

        String text() {
            final StringBuilder text = new StringBuilder("[");
            for (Object item : items) {
                if (text.length() > 1) text.append(", ");
                text.append(ValueTree.text(item));
                if (text.length() > MAX_TEXT) break;
            }
            return text.append(more ? ", …]" : "]").toString();
        }
    }

    private Map<String, Object> node(final Object given, final int depth) {
        nodes++;
        final Map<String, Object> node = new LinkedHashMap<>();
        // A stream or iterator (a navigation not yet collected with \#[]): what it gives, read once, here.
        final Object value = given instanceof java.util.stream.BaseStream<?, ?> stream ? Drained.of(stream.iterator(), "Stream")
                : given instanceof Iterator<?> iterator ? Drained.of(iterator, "Iterator") : given;
        if (value instanceof Drained drained) {
            node.put("kind", "sequence");
            node.put("type", drained.type());
            if (drained.more()) {
                node.put("truncated", true);
            } else {
                node.put("size", drained.items().size());
            }
            node.put("text", drained.text());
            final List<Map<String, Object>> items = new ArrayList<>();
            for (Object item : drained.items()) {
                if (nodes >= MAX_NODES || depth >= MAX_DEPTH) {
                    node.put("truncated", true);
                    break;
                }
                items.add(node(item, depth + 1));
            }
            node.put("items", items);
            return node;
        }
        if (value == null) {
            node.put("kind", "null");
            return node;
        }
        node.put("type", typeName(value.getClass()));
        if (value instanceof CharSequence || value instanceof Character) {
            node.put("kind", value instanceof Character ? "scalar" : "string");
            node.put("text", text(value));
            return node;
        }
        if (isScalar(value)) {
            node.put("kind", "scalar");
            node.put("text", text(value));
            return node;
        }
        if (ancestors.contains(value)) {
            node.put("kind", "cycle");
            node.put("text", "(this " + typeName(value.getClass()) + " again)");
            return node;
        }
        final boolean full = depth >= MAX_DEPTH || nodes >= MAX_NODES;
        ancestors.add(value);
        try {
            if (value instanceof Map<?, ?> map) {
                node.put("kind", "map");
                node.put("size", map.size());
                if (full) return leaf(node, value);
                final List<Map<String, Object>> entries = new ArrayList<>();
                for (Map.Entry<?, ?> entry : map.entrySet()) {
                    if (entries.size() >= MAX_ITEMS || nodes >= MAX_NODES) {
                        node.put("truncated", true);
                        break;
                    }
                    final Map<String, Object> pair = new LinkedHashMap<>();
                    pair.put("key", withText(node(entry.getKey(), depth + 1), entry.getKey()));
                    pair.put("value", node(entry.getValue(), depth + 1));
                    entries.add(pair);
                }
                node.put("entries", entries);
            } else if (value.getClass().isArray()) {
                node.put("kind", "array");
                final int length = Array.getLength(value);
                node.put("size", length);
                if (full) return leaf(node, value);
                final List<Map<String, Object>> items = new ArrayList<>();
                for (int i = 0; i < length; i++) {
                    if (items.size() >= MAX_ITEMS || nodes >= MAX_NODES) {
                        node.put("truncated", true);
                        break;
                    }
                    items.add(node(Array.get(value, i), depth + 1));
                }
                node.put("items", items);
            } else if (value instanceof Iterable<?> iterable) {
                node.put("kind", value instanceof Set ? "set" : value instanceof List ? "list" : "sequence");
                if (value instanceof Collection<?> collection) node.put("size", collection.size());
                if (full) return leaf(node, value);
                final List<Map<String, Object>> items = new ArrayList<>();
                final Iterator<?> iterator = iterable.iterator();
                while (iterator.hasNext()) {
                    if (items.size() >= MAX_ITEMS || nodes >= MAX_NODES) {
                        node.put("truncated", true);
                        break;
                    }
                    items.add(node(iterator.next(), depth + 1));
                }
                if (!node.containsKey("size") && !node.containsKey("truncated")) node.put("size", items.size());
                node.put("items", items);
            } else {
                node.put("kind", "object");
                final List<Map<String, Object>> fields = full ? List.of() : fields(value, depth);
                if (fields.isEmpty()) {
                    node.put("text", text(value));
                } else {
                    node.put("fields", fields);
                }
            }
            return node;
        } finally {
            ancestors.remove(value);
        }
    }

    /** A collection too deep, or past the node budget, shown by its text alone. */
    private static Map<String, Object> leaf(final Map<String, Object> node, final Object value) {
        node.put("truncated", true);
        node.put("text", text(value));
        return node;
    }

    private static Map<String, Object> withText(final Map<String, Object> node, final Object value) {
        node.putIfAbsent("text", text(value));
        return node;
    }

    /** A record's components, or the fields of a class a script declared; none for other classes. */
    private List<Map<String, Object>> fields(final Object value, final int depth) {
        final List<Map<String, Object>> fields = new ArrayList<>();
        try {
            if (value instanceof Record) {
                for (RecordComponent component : value.getClass().getRecordComponents()) {
                    final var accessor = component.getAccessor();
                    accessor.setAccessible(true);
                    fields.add(field(component.getName(), node(accessor.invoke(value), depth + 1)));
                }
            } else if (isScriptClass(value.getClass())) {
                for (Class<?> c = value.getClass(); c != null && c != Object.class; c = c.getSuperclass()) {
                    for (Field field : c.getDeclaredFields()) {
                        if (Modifier.isStatic(field.getModifiers()) || field.isSynthetic()) continue;
                        field.setAccessible(true);
                        fields.add(field(field.getName(), node(field.get(value), depth + 1)));
                    }
                }
            }
        } catch (ReflectiveOperationException | RuntimeException e) {
            return List.of();                                    // not readable: shown as text
        }
        return fields;
    }

    private static Map<String, Object> field(final String name, final Map<String, Object> value) {
        final Map<String, Object> field = new LinkedHashMap<>();
        field.put("name", name);
        field.put("value", value);
        return field;
    }

    /** A class a script declared: compiled by Universel, so not from the JDK or a library's package. */
    private static boolean isScriptClass(final Class<?> type) {
        final ClassLoader loader = type.getClassLoader();
        return !type.isHidden() && !type.isSynthetic() && loader != null && loader != ClassLoader.getSystemClassLoader()
               && loader != ClassLoader.getPlatformClassLoader();
    }

    private static boolean isScalar(final Object value) {
        return value instanceof Number || value instanceof Boolean || value instanceof Enum<?>
               || value instanceof TemporalAccessor || value instanceof TemporalAmount || value instanceof UUID
               || value instanceof Class<?>;
    }

    /** A class's name without its package: {@code ArrayList}, {@code Map.Entry}, {@code int[]}. */
    public static String typeName(final Class<?> type) {
        if (type.isArray()) return typeName(type.getComponentType()) + "[]";
        final String name = type.getName();
        final int dot = name.lastIndexOf('.');
        return (dot < 0 ? name : name.substring(dot + 1)).replace('$', '.');
    }

    /**
     * A type's name with its packages taken out: {@code List<String>} for {@code java.util.List<java.lang.String>}.
     * The type is a Java class or type, or a Universel type, named by its {@code toString()}.
     */
    public static String typeName(final Object type) {
        if (type == null) return null;
        if (type instanceof Class<?> c) return typeName(c);
        final String name = type instanceof java.lang.reflect.Type t ? t.getTypeName() : String.valueOf(type);
        return name.replaceAll("\\b[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)*\\.(?=[A-Za-z_$])", "")
                   .replace('$', '.');
    }
}
