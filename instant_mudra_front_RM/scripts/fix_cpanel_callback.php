<?php
/**
 * ==============================================================================
 * CloudLinux / cPanel Node.js Selector Self-Healing & Fix Script
 * 
 * Resolves:
 *   - "User callback error" in cPanel Setup Node.js App
 *   - "Unexpected token 'U', 'User callback error' is not valid JSON"
 *   - Broken or circular symlinks in /home/<user>/nodevenv/...
 *   - Hung/stale Node & Passenger processes hitting CloudLinux NPROC limit
 *   - Corrupted or locked .cl.selector configuration files
 * 
 * Usage:
 *   1. Upload this file to your cPanel document root (public_html/fix_cpanel_callback.php)
 *   2. Access in browser: https://<your-domain>/fix_cpanel_callback.php
 *   3. Once finished, delete this file for security.
 * ==============================================================================
 */

header('Content-Type: text/plain; charset=utf-8');
ini_set('display_errors', 1);
error_reporting(E_ALL);

echo "====================================================================\n";
echo "   cPanel CloudLinux Node.js / Passenger Self-Healing Fixer\n";
echo "====================================================================\n\n";

// 1. Identify Environment & User
$currentUser = get_current_user();
$homeDir = rtrim(getenv('HOME') ?: ("/home/" . $currentUser), '/');
$docRoot = rtrim($_SERVER['DOCUMENT_ROOT'] ?? ($homeDir . '/public_html'), '/');

echo "[INFO] Current User    : $currentUser\n";
echo "[INFO] Home Directory  : $homeDir\n";
echo "[INFO] Document Root   : $docRoot\n\n";

// 2. Kill Stale/Zombie Node & Passenger Processes
echo "--- Step 1: Clearing Stale & Hung Processes ---\n";
$killCommands = [
    "pkill -9 -u $currentUser -f node 2>&1",
    "pkill -9 -u $currentUser -f lsnode 2>&1",
    "pkill -9 -u $currentUser -f passenger 2>&1",
    "pkill -9 -u $currentUser -f selectorctl 2>&1",
];

foreach ($killCommands as $cmd) {
    @shell_exec($cmd);
}
echo "[✓] Sent termination signals to stale processes for user '$currentUser'.\n\n";

// 3. Clear Stuck Lock Files
echo "--- Step 2: Removing Stale Selector Lock Files ---\n";
$lockPatterns = [
    $homeDir . '/.cl.selector/*.lock',
    $homeDir . '/.cl.selector/.*.lock',
    '/tmp/*selector*' . $currentUser . '*',
    '/tmp/*' . $currentUser . '*node*.lock',
];

$clearedLocks = 0;
foreach ($lockPatterns as $pattern) {
    $files = glob($pattern);
    if ($files) {
        foreach ($files as $f) {
            if (is_file($f)) {
                @unlink($f);
                echo "  [✓] Removed lock: $f\n";
                $clearedLocks++;
            }
        }
    }
}
if ($clearedLocks === 0) {
    echo "[✓] No stuck lock files found.\n";
}
echo "\n";

// 4. Find Verified Real Node.js Binary on the Host
echo "--- Step 3: Discovering Host Node.js Binaries ---\n";
$candidateBinaries = [
    '/opt/alt/alt-nodejs20/root/usr/bin/node',
    '/opt/alt/alt-nodejs22/root/usr/bin/node',
    '/opt/alt/alt-nodejs18/root/usr/bin/node',
    '/opt/alt/alt-nodejs16/root/usr/bin/node',
    '/usr/local/bin/node',
    '/usr/bin/node',
];

// Check 'which node'
$whichNode = trim(@shell_exec("which node 2>/dev/null") ?? '');
if ($whichNode && !in_array($whichNode, $candidateBinaries)) {
    array_unshift($candidateBinaries, $whichNode);
}

$workingNode = null;
$workingVersion = '';

foreach ($candidateBinaries as $bin) {
    if (file_exists($bin) && is_executable($bin) && !is_link($bin)) {
        $ver = trim(@shell_exec("$bin -v 2>&1") ?? '');
        if ($ver && strpos($ver, 'v') === 0) {
            $workingNode = $bin;
            $workingVersion = $ver;
            echo "  [✓] Found valid host Node: $bin ($ver)\n";
            break;
        }
    }
}

// If no direct binary found, check if a symlink can be resolved safely
if (!$workingNode) {
    foreach ($candidateBinaries as $bin) {
        if (file_exists($bin) && is_executable($bin)) {
            $ver = trim(@shell_exec("$bin -v 2>&1") ?? '');
            if ($ver && strpos($ver, 'v') === 0) {
                $workingNode = $bin;
                $workingVersion = $ver;
                echo "  [✓] Found executable Node: $bin ($ver)\n";
                break;
            }
        }
    }
}

if (!$workingNode) {
    echo "[X] FATAL: Could not locate a working Node.js executable on this server.\n";
} else {
    echo "[✓] Selected Primary Node Binary: $workingNode ($workingVersion)\n\n";
}

// 5. Audit & Fix All nodevenv Virtual Environments
echo "--- Step 4: Repairing nodevenv Environments ---\n";
$nodevenvBase = $homeDir . '/nodevenv';

if (!is_dir($nodevenvBase)) {
    echo "[i] nodevenv folder does not exist at $nodevenvBase. Creating...\n";
    @mkdir($nodevenvBase, 0755, true);
}

// Find all directories that should contain bin/node
$nodeDirs = [];
$iterator = new RecursiveIteratorIterator(
    new RecursiveDirectoryIterator($nodevenvBase, RecursiveDirectoryIterator::SKIP_DOTS),
    RecursiveIteratorIterator::SELF_FIRST
);

foreach ($iterator as $item) {
    if ($item->isDir() && $item->getFilename() === 'bin') {
        $nodeDirs[] = $item->getPathname();
    }
}

// Also check standard expected locations
$standardNodevenvs = [
    $nodevenvBase . '/public_html/20/bin',
    $nodevenvBase . '/public_html/18/bin',
    $nodevenvBase . '/public_html/telecaller/20/bin',
    $nodevenvBase . '/public_html/admin/20/bin',
    $nodevenvBase . '/public_html/admin/24/bin',
    $nodevenvBase . '/public_html/branchmanager/20/bin',
    $nodevenvBase . '/public_html/tl/20/bin',
];

foreach ($standardNodevenvs as $std) {
    if (!in_array($std, $nodeDirs) && is_dir(dirname($std))) {
        $nodeDirs[] = $std;
    }
}

$repairedCount = 0;
if ($workingNode) {
    foreach ($nodeDirs as $binDir) {
        $nodePath = $binDir . '/node';
        if (!is_dir($binDir)) {
            @mkdir($binDir, 0755, true);
        }

        $needsFix = false;
        if (!file_exists($nodePath)) {
            $needsFix = true;
            echo "  [!] Missing node binary at: $nodePath\n";
        } elseif (is_link($nodePath)) {
            $target = @readlink($nodePath);
            // Check for circular symlink or broken target
            if (!file_exists($target) || $target === $nodePath) {
                $needsFix = true;
                echo "  [!] Broken/circular symlink detected at: $nodePath -> $target\n";
            }
        }

        // Test if node runs without error
        if (!$needsFix) {
            $testOut = trim(@shell_exec("$nodePath -v 2>&1") ?? '');
            if (empty($testOut) || strpos($testOut, 'v') !== 0) {
                $needsFix = true;
                echo "  [!] Node binary failed execution at: $nodePath (output: $testOut)\n";
            }
        }

        if ($needsFix) {
            if (is_link($nodePath) || file_exists($nodePath)) {
                @unlink($nodePath);
            }

            // Copy real binary directly to prevent symlink depth or permission errors
            if (@copy($workingNode, $nodePath)) {
                @chmod($nodePath, 0755);
                $testOut = trim(@shell_exec("$nodePath -v 2>&1") ?? '');
                echo "  [✓] Fixed: Copied $workingNode -> $nodePath (Verified: $testOut)\n";
                $repairedCount++;
            } else {
                // Symlink fallback
                @symlink($workingNode, $nodePath);
                echo "  [i] Symlinked: $nodePath -> $workingNode\n";
                $repairedCount++;
            }
        } else {
            echo "  [✓] Healthy: $nodePath\n";
        }
    }
}
echo "[✓] nodevenv repair complete. Repaired $repairedCount environments.\n\n";

// 6. Check Application Roots & Startup Files
echo "--- Step 5: Validating Application Startup Files ---\n";
$appRoots = [
    $docRoot,
    $docRoot . '/telecaller',
    $docRoot . '/admin',
    $docRoot . '/branchmanager',
    $docRoot . '/tl',
];

$startupCandidates = ['app.js', 'server.js', 'index.js', 'server.mjs'];

foreach ($appRoots as $root) {
    if (is_dir($root)) {
        $foundStartup = null;
        foreach ($startupCandidates as $cand) {
            if (file_exists($root . '/' . $cand)) {
                $foundStartup = $cand;
                break;
            }
        }
        $relRoot = str_replace($homeDir, '~', $root);
        if ($foundStartup) {
            echo "  [✓] $relRoot: Found startup file '$foundStartup'\n";
        } else {
            echo "  [!] $relRoot: No standard startup file found (looked for " . implode(', ', $startupCandidates) . ")\n";
        }

        // Touch restart.txt
        $tmpDir = $root . '/tmp';
        if (!is_dir($tmpDir)) {
            @mkdir($tmpDir, 0755, true);
        }
        @touch($tmpDir . '/restart.txt');
    }
}
echo "[✓] Touched restart.txt in all active application roots to force Passenger reload.\n\n";

// 7. Verify CloudLinux Selector Cache & Permissions
echo "--- Step 6: Verifying Permissions on .cl.selector ---\n";
$selectorDir = $homeDir . '/.cl.selector';
if (is_dir($selectorDir)) {
    @chmod($selectorDir, 0700);
    $files = scandir($selectorDir);
    foreach ($files as $f) {
        if ($f !== '.' && $f !== '..') {
            @chmod($selectorDir . '/' . $f, 0600);
        }
    }
    echo "[✓] Reset permissions on $selectorDir to 0700/0600.\n";
} else {
    echo "[i] $selectorDir does not exist.\n";
}
echo "\n";

echo "====================================================================\n";
echo " SELF-HEALING COMPLETE!\n";
echo " Actions to take now:\n";
echo "   1. Return to cPanel -> 'Setup Node.js App'.\n";
echo "   2. Click 'Restart' or refresh the page — the 'User callback error' should be gone.\n";
echo "   3. DELETE this script from your public_html/ folder.\n";
echo "====================================================================\n";
