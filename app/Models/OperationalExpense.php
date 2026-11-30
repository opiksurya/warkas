<?php

namespace App\Models;

use App\Models\Concerns\BelongsToStore;
use Illuminate\Database\Eloquent\Model;

class OperationalExpense extends Model
{
    use BelongsToStore;

    protected $guarded = ['id'];

    protected $casts = [
        'amount' => 'float',
    ];
}
